package main

import (
	"fmt"
	"log"
	"math"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

type Question struct {
	ID         int    `json:"id"`
	Type       string `json:"type"` // "BALANCE" 또는 "ZOOM"
	IsPractice bool   `json:"isPractice"`
	Title      string `json:"title"`
	TimeLimit  int    `json:"timeLimit"`
	// BALANCE 전용
	OptionA string `json:"optionA,omitempty"`
	OptionB string `json:"optionB,omitempty"`
	// ZOOM 전용
	ImageURL      string   `json:"imageUrl,omitempty"`
	ZoomScale     float64  `json:"zoomScale,omitempty"`
	ZoomOrigin    string   `json:"zoomOrigin,omitempty"`
	Answers       []string `json:"-"`
	DisplayAnswer string   `json:"displayAnswer,omitempty"`
}

type Player struct {
	ID       string `json:"id"`
	Nickname string `json:"nickname"`
	Avatar   string `json:"avatar"`
	Score    int    `json:"score"`
}

type Submission struct {
	Choice      string
	SubmittedAt time.Time
}

type ZoomCorrectEntry struct {
	PlayerID   string  `json:"playerId"`
	Nickname   string  `json:"nickname"`
	Points     int     `json:"points"`
	ElapsedSec float64 `json:"elapsedSec"`
}

type RoundResult struct {
	// BALANCE 결과
	OptionAVoters []string `json:"optionAVoters,omitempty"`
	OptionBVoters []string `json:"optionBVoters,omitempty"`
	// ZOOM 결과
	CorrectEntries []ZoomCorrectEntry `json:"correctEntries,omitempty"`
	DisplayAnswer  string             `json:"displayAnswer,omitempty"`
}

type ClientMessage struct {
	Type     string `json:"type"`
	PlayerID string `json:"playerId,omitempty"`
	Choice   string `json:"choice,omitempty"`
}

type StateSyncMessage struct {
	Type          string       `json:"type"`
	Phase         string       `json:"phase"` // LOBBY, INTRO, QUESTION, RESULT, FINAL
	Players       []Player     `json:"players"`
	Question      *Question    `json:"question"`
	QuestionLabel string       `json:"questionLabel"` // 예: "練習問題", "第1問"
	NextPhaseHint string       `json:"nextPhaseHint"` // "QUESTION", "INTRO", "FINAL"
	RoundResult   *RoundResult `json:"roundResult"`
}

// 1부: 밸런스 게임 (연습 1 + 본게임) -> 2부: 줌 이미지 퀴즈 (연습 1 + 본게임)
var defaultQuestions = []Question{
	// === 第1ゲーム：バランスゲーム ===
	{
		ID: 1, Type: "BALANCE", IsPractice: true,
		Title:   "【練習】朝ごはんに食べるならどっち？",
		OptionA: "🍚 ご飯派", OptionB: "🍞 パン派",
		TimeLimit: 10,
	},
	{
		ID: 2, Type: "BALANCE", IsPractice: false,
		Title:   "一生どちらか一つの季節しか生きられないなら？",
		OptionA: "🔥 真夏（35℃）", OptionB: "❄️ 真冬（-15℃）",
		TimeLimit: 10,
	},
	{
		ID: 3, Type: "BALANCE", IsPractice: false,
		Title:   "会社の福利厚生、どちらか一つ選ぶなら？",
		OptionA: "💰 年収10%アップ", OptionB: "🏖️ 週休3日制",
		TimeLimit: 10,
	},

	// === 第2ゲーム：ズーム画像クイズ ===
	{
		ID: 4, Type: "ZOOM", IsPractice: true,
		Title:         "【練習】この動物は何でしょう？",
		ImageURL:      "/images/cat.jpg",
		ZoomScale:     4.5,
		ZoomOrigin:    "40% 35%",
		Answers:       []string{"猫", "ねこ", "ネコ", "고양이", "cat"},
		DisplayAnswer: "猫 (고양이 / Cat)",
		TimeLimit:     20,
	},
	{
		ID: 5, Type: "ZOOM", IsPractice: false,
		Title:         "これは何でしょう？（日本語・韓国語・英語OK）",
		ImageURL:      "/images/takoyaki.jpg",
		ZoomScale:     4.5,
		ZoomOrigin:    "50% 50%",
		Answers:       []string{"たこ焼き", "たこやき", "タコヤキ", "타코야끼", "타코야키", "takoyaki"},
		DisplayAnswer: "たこ焼き (타코야끼 / Takoyaki)",
		TimeLimit:     20,
	},
}

type Hub struct {
	mu                sync.Mutex
	clients           map[*websocket.Conn]bool
	players           map[string]*Player
	submissions       map[string]Submission
	phase             string
	qIndex            int
	questionStartedAt time.Time
	questions         []Question
	lastResult        *RoundResult
}

func NewHub() *Hub {
	return &Hub{
		clients:     make(map[*websocket.Conn]bool),
		players:     make(map[string]*Player),
		submissions: make(map[string]Submission),
		phase:       "LOBBY",
		qIndex:      0,
		questions:   defaultQuestions,
	}
}

func (h *Hub) AddPlayer(nickname, avatar string) Player {
	h.mu.Lock()
	defer h.mu.Unlock()

	p := &Player{
		ID:       uuid.New().String(),
		Nickname: nickname,
		Avatar:   avatar,
		Score:    0,
	}
	h.players[p.ID] = p
	h.broadcastLocked()
	return *p
}

func (h *Hub) AddClient(conn *websocket.Conn) {
	h.mu.Lock()
	h.clients[conn] = true
	h.broadcastLocked()
	h.mu.Unlock()
}

func (h *Hub) RemoveClient(conn *websocket.Conn) {
	h.mu.Lock()
	delete(h.clients, conn)
	conn.Close()
	h.mu.Unlock()
}

func normalize(s string) string {
	return strings.ToLower(strings.TrimSpace(s))
}

func (h *Hub) HandleMessage(msg ClientMessage) {
	h.mu.Lock()
	defer h.mu.Unlock()

	switch msg.Type {
	case "NEXT_STEP":
		if len(h.questions) == 0 {
			return
		}
		switch h.phase {
		case "LOBBY":
			h.qIndex = 0
			h.phase = "INTRO"
			h.lastResult = nil
			h.broadcastLocked()

		case "INTRO":
			h.phase = "QUESTION"
			h.submissions = make(map[string]Submission)
			h.lastResult = nil
			h.questionStartedAt = time.Now()
			h.broadcastLocked()

		case "RESULT":
			if h.qIndex+1 >= len(h.questions) {
				h.phase = "FINAL"
				h.broadcastLocked()
				return
			}
			prevType := h.questions[h.qIndex].Type
			h.qIndex++
			nextType := h.questions[h.qIndex].Type
			h.lastResult = nil

			// 게임 종류가 바뀌면 게임 설명(INTRO) 화면으로 이동
			if prevType != nextType {
				h.phase = "INTRO"
			} else {
				h.phase = "QUESTION"
				h.submissions = make(map[string]Submission)
				h.questionStartedAt = time.Now()
			}
			h.broadcastLocked()
		}

	case "VOTE":
		if h.phase != "QUESTION" {
			return
		}
		if _, exists := h.players[msg.PlayerID]; !exists {
			return
		}
		q := h.questions[h.qIndex]
		if q.Type == "BALANCE" && (msg.Choice == "A" || msg.Choice == "B") {
			h.submissions[msg.PlayerID] = Submission{
				Choice:      msg.Choice,
				SubmittedAt: time.Now(),
			}
		} else if q.Type == "ZOOM" && strings.TrimSpace(msg.Choice) != "" {
			// 수정 시 제출 시각도 현재 시각으로 갱신
			h.submissions[msg.PlayerID] = Submission{
				Choice:      msg.Choice,
				SubmittedAt: time.Now(),
			}
		}

	case "FINISH_QUESTION":
		if h.phase != "QUESTION" {
			return
		}
		q := h.questions[h.qIndex]
		res := &RoundResult{}

		if q.Type == "BALANCE" {
			res.OptionAVoters = []string{}
			res.OptionBVoters = []string{}
			var aIDs, bIDs []string

			for pid, sub := range h.submissions {
				p, ok := h.players[pid]
				if !ok {
					continue
				}
				if sub.Choice == "A" {
					res.OptionAVoters = append(res.OptionAVoters, p.Nickname)
					aIDs = append(aIDs, pid)
				} else if sub.Choice == "B" {
					res.OptionBVoters = append(res.OptionBVoters, p.Nickname)
					bIDs = append(bIDs, pid)
				}
			}

			// 연습 문제가 아닐 때만 점수 부여
			if !q.IsPractice {
				var winnerIDs []string
				if len(aIDs) > len(bIDs) {
					winnerIDs = aIDs
				} else if len(bIDs) > len(aIDs) {
					winnerIDs = bIDs
				} else {
					winnerIDs = append(aIDs, bIDs...)
				}
				for _, id := range winnerIDs {
					h.players[id].Score += 100
				}
			}
		} else if q.Type == "ZOOM" {
			res.CorrectEntries = []ZoomCorrectEntry{}
			res.DisplayAnswer = q.DisplayAnswer

			validAnswers := make(map[string]bool)
			for _, ans := range q.Answers {
				validAnswers[normalize(ans)] = true
			}

			limit := float64(q.TimeLimit)
			if limit <= 0 {
				limit = 20
			}

			for pid, sub := range h.submissions {
				p, ok := h.players[pid]
				if !ok {
					continue
				}
				if validAnswers[normalize(sub.Choice)] {
					elapsed := sub.SubmittedAt.Sub(h.questionStartedAt).Seconds()
					if elapsed < 0 {
						elapsed = 0
					}
					if elapsed > limit {
						elapsed = limit
					}
					elapsedRounded := math.Round(elapsed*10) / 10

					earned := 0
					if !q.IsPractice {
						// 기본 100점 + 남은 시간 비율에 따른 스피드 보너스 (최대 +100점)
						ratio := (limit - elapsed) / limit
						earned = 100 + int(math.Round(ratio*100))
						p.Score += earned
					}

					res.CorrectEntries = append(res.CorrectEntries, ZoomCorrectEntry{
						PlayerID:   pid,
						Nickname:   p.Nickname,
						Points:     earned,
						ElapsedSec: elapsedRounded,
					})
				}
			}

			// 빠른 순서(소요 시간 오름차순)로 정렬
			sort.Slice(res.CorrectEntries, func(i, j int) bool {
				return res.CorrectEntries[i].ElapsedSec < res.CorrectEntries[j].ElapsedSec
			})
		}

		h.lastResult = res
		h.phase = "RESULT"
		h.broadcastLocked()

	case "RESET_GAME":
		h.players = make(map[string]*Player)
		h.submissions = make(map[string]Submission)
		h.phase = "LOBBY"
		h.qIndex = 0
		h.lastResult = nil
		h.broadcastLocked()
	}
}

func (h *Hub) getQuestionLabelLocked() string {
	if len(h.questions) == 0 || h.qIndex >= len(h.questions) {
		return ""
	}
	cur := h.questions[h.qIndex]
	if cur.IsPractice {
		return "練習問題"
	}
	// 같은 게임 타입 내에서 본게임 몇 번째 문제인지 계산
	num := 0
	for i := 0; i <= h.qIndex; i++ {
		if h.questions[i].Type == cur.Type && !h.questions[i].IsPractice {
			num++
		}
	}
	return fmt.Sprintf("第%d問", num)
}

func (h *Hub) getNextPhaseHintLocked() string {
	if h.qIndex+1 >= len(h.questions) {
		return "FINAL"
	}
	if h.questions[h.qIndex].Type != h.questions[h.qIndex+1].Type {
		return "INTRO"
	}
	return "QUESTION"
}

func (h *Hub) broadcastLocked() {
	players := make([]Player, 0, len(h.players))
	for _, p := range h.players {
		players = append(players, *p)
	}
	sort.Slice(players, func(i, j int) bool {
		if players[i].Score == players[j].Score {
			return players[i].Nickname < players[j].Nickname
		}
		return players[i].Score > players[j].Score
	})

	var currentQ *Question
	if len(h.questions) > 0 && h.qIndex < len(h.questions) {
		q := h.questions[h.qIndex]
		if h.phase == "QUESTION" || h.phase == "INTRO" {
			q.DisplayAnswer = ""
		}
		currentQ = &q
	}

	payload := StateSyncMessage{
		Type:          "STATE_SYNC",
		Phase:         h.phase,
		Players:       players,
		Question:      currentQ,
		QuestionLabel: h.getQuestionLabelLocked(),
		NextPhaseHint: h.getNextPhaseHintLocked(),
		RoundResult:   h.lastResult,
	}

	for conn := range h.clients {
		if err := conn.WriteJSON(payload); err != nil {
			log.Println("ws write error:", err)
			conn.Close()
			delete(h.clients, conn)
		}
	}
}

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

func main() {
	hub := NewHub()
	r := gin.Default()

	r.POST("/api/join", func(c *gin.Context) {
		var req struct {
			Nickname string `json:"nickname" binding:"required"`
			Avatar   string `json:"avatar"`
		}
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "ニックネームを入力してください"})
			return
		}
		if req.Avatar == "" {
			req.Avatar = "🦊"
		}
		player := hub.AddPlayer(req.Nickname, req.Avatar)
		c.JSON(http.StatusOK, player)
	})

	r.GET("/ws", func(c *gin.Context) {
		conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
		if err != nil {
			log.Println("WS upgrade error:", err)
			return
		}
		hub.AddClient(conn)
		defer hub.RemoveClient(conn)

		for {
			var msg ClientMessage
			if err := conn.ReadJSON(&msg); err != nil {
				break
			}
			hub.HandleMessage(msg)
		}
	})

	r.Static("/assets", "./dist/assets")
	r.Static("/images", "./dist/images")
	r.StaticFile("/bgm.mp3", "./dist/bgm.mp3")

	r.NoRoute(func(c *gin.Context) {
		c.File("./dist/index.html")
	})

	log.Println("🚀 クイズサーバー起動中: :8080")
	r.Run(":8080")
}
