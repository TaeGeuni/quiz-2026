package main

import (
	"log"
	"net/http"
	"sort"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

type Question struct {
	ID        int    `json:"id"`
	Type      string `json:"type"` // "BALANCE" 또는 "ZOOM"
	Title     string `json:"title"`
	TimeLimit int    `json:"timeLimit"`
	// BALANCE 전용
	OptionA string `json:"optionA,omitempty"`
	OptionB string `json:"optionB,omitempty"`
	// ZOOM 전용
	ImageURL      string   `json:"imageUrl,omitempty"`
	ZoomScale     float64  `json:"zoomScale,omitempty"`     // 확대 배율 (예: 4.5)
	ZoomOrigin    string   `json:"zoomOrigin,omitempty"`    // 확대 중심점 (예: "50% 50%", "30% 40%")
	Answers       []string `json:"-"`                       // 채점용 복수 정답 (클라이언트에 숨김)
	DisplayAnswer string   `json:"displayAnswer,omitempty"` // 결과 화면 표시용 정답
}

type Player struct {
	ID       string `json:"id"`
	Nickname string `json:"nickname"`
	Avatar   string `json:"avatar"`
	Score    int    `json:"score"`
}

type RoundResult struct {
	// BALANCE 결과
	OptionAVoters []string `json:"optionAVoters,omitempty"`
	OptionBVoters []string `json:"optionBVoters,omitempty"`
	// ZOOM 결과
	CorrectPlayers   []string `json:"correctPlayers,omitempty"`   // 정답자 닉네임 목록
	CorrectPlayerIDs []string `json:"correctPlayerIds,omitempty"` // 본인 정답 여부 확인용 ID 목록
	DisplayAnswer    string   `json:"displayAnswer,omitempty"`
}

type ClientMessage struct {
	Type     string `json:"type"`
	Index    int    `json:"index,omitempty"`
	PlayerID string `json:"playerId,omitempty"`
	Choice   string `json:"choice,omitempty"` // BALANCE: "A"|"B", ZOOM: 입력한 텍스트
}

type StateSyncMessage struct {
	Type           string       `json:"type"`
	Phase          string       `json:"phase"`
	Players        []Player     `json:"players"`
	Question       *Question    `json:"question"`
	QuestionIndex  int          `json:"questionIndex"`
	TotalQuestions int          `json:"totalQuestions"`
	RoundResult    *RoundResult `json:"roundResult"`
}

// 忘年会クイズの問題リスト（BALANCE と ZOOM を自由に混ぜてOK）
var defaultQuestions = []Question{
	{
		ID: 1, Type: "BALANCE",
		Title:   "一生どちらか一つの季節しか生きられないなら？",
		OptionA: "🔥 真夏（35℃）", OptionB: "❄️ 真冬（-15℃）",
		TimeLimit: 10,
	},
	{
		ID: 2, Type: "ZOOM",
		Title:         "これは何でしょう？（日本語・韓国語・英語OK）",
		ImageURL:      "/images/takoyaki.jpg",
		ZoomScale:     4.5,
		ZoomOrigin:    "50% 50%",
		Answers:       []string{"たこ焼き", "たこやき", "タコヤキ", "타코야끼", "타코야키", "takoyaki"},
		DisplayAnswer: "たこ焼き (타코야끼 / Takoyaki)",
		TimeLimit:     20,
	},
	{
		ID: 3, Type: "BALANCE",
		Title:   "会社の福利厚生、どちらか一つ選ぶなら？",
		OptionA: "💰 年収10%アップ", OptionB: "🏖️ 週休3日制",
		TimeLimit: 10,
	},
	{
		ID: 4, Type: "ZOOM",
		Title:         "この動物は何でしょう？",
		ImageURL:      "/images/cat.jpg",
		ZoomScale:     5.0,
		ZoomOrigin:    "40% 35%",
		Answers:       []string{"猫", "ねこ", "ネコ", "고양이", "cat"},
		DisplayAnswer: "猫 (고양이 / Cat)",
		TimeLimit:     20,
	},
}

type Hub struct {
	mu          sync.Mutex
	clients     map[*websocket.Conn]bool
	players     map[string]*Player
	submissions map[string]string // 현재 라운드 제출값 (playerID -> "A"|"B" 또는 텍스트)
	phase       string            // LOBBY, QUESTION, RESULT, FINAL
	qIndex      int
	questions   []Question
	lastResult  *RoundResult
}

func NewHub() *Hub {
	return &Hub{
		clients:     make(map[*websocket.Conn]bool),
		players:     make(map[string]*Player),
		submissions: make(map[string]string),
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

// 대소문자·앞뒤 공백 무시 비교
func normalize(s string) string {
	return strings.ToLower(strings.TrimSpace(s))
}

func (h *Hub) HandleMessage(msg ClientMessage) {
	h.mu.Lock()
	defer h.mu.Unlock()

	switch msg.Type {
	case "START_QUESTION":
		if msg.Index >= 0 && msg.Index < len(h.questions) {
			h.qIndex = msg.Index
			h.phase = "QUESTION"
			h.submissions = make(map[string]string)
			h.lastResult = nil
			h.broadcastLocked()
		}

	case "VOTE": // BALANCE 선택 & ZOOM 단어 제출 공용
		if h.phase != "QUESTION" {
			return
		}
		if _, exists := h.players[msg.PlayerID]; !exists {
			return
		}
		q := h.questions[h.qIndex]
		if q.Type == "BALANCE" && (msg.Choice == "A" || msg.Choice == "B") {
			h.submissions[msg.PlayerID] = msg.Choice
		} else if q.Type == "ZOOM" && strings.TrimSpace(msg.Choice) != "" {
			h.submissions[msg.PlayerID] = msg.Choice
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

			for pid, choice := range h.submissions {
				p, ok := h.players[pid]
				if !ok {
					continue
				}
				if choice == "A" {
					res.OptionAVoters = append(res.OptionAVoters, p.Nickname)
					aIDs = append(aIDs, pid)
				} else if choice == "B" {
					res.OptionBVoters = append(res.OptionBVoters, p.Nickname)
					bIDs = append(bIDs, pid)
				}
			}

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
		} else if q.Type == "ZOOM" {
			res.CorrectPlayers = []string{}
			res.CorrectPlayerIDs = []string{}
			res.DisplayAnswer = q.DisplayAnswer

			validAnswers := make(map[string]bool)
			for _, ans := range q.Answers {
				validAnswers[normalize(ans)] = true
			}

			for pid, userInput := range h.submissions {
				p, ok := h.players[pid]
				if !ok {
					continue
				}
				if validAnswers[normalize(userInput)] {
					p.Score += 100
					res.CorrectPlayers = append(res.CorrectPlayers, p.Nickname)
					res.CorrectPlayerIDs = append(res.CorrectPlayerIDs, pid)
				}
			}
		}

		h.lastResult = res
		h.phase = "RESULT"
		h.broadcastLocked()

	case "SHOW_FINAL":
		h.phase = "FINAL"
		h.broadcastLocked()

	case "RESET_GAME":
		h.players = make(map[string]*Player)
		h.submissions = make(map[string]string)
		h.phase = "LOBBY"
		h.qIndex = 0
		h.lastResult = nil
		h.broadcastLocked()
	}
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
		// 문제 진행 중에는 정답 텍스트를 비워서 전송
		if h.phase == "QUESTION" {
			q.DisplayAnswer = ""
		}
		currentQ = &q
	}

	payload := StateSyncMessage{
		Type:           "STATE_SYNC",
		Phase:          h.phase,
		Players:        players,
		Question:       currentQ,
		QuestionIndex:  h.qIndex,
		TotalQuestions: len(h.questions),
		RoundResult:    h.lastResult,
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

	// 정적 파일 서빙 (assets, images, bgm)
	r.Static("/assets", "./dist/assets")
	r.Static("/images", "./dist/images")
	r.StaticFile("/bgm.mp3", "./dist/bgm.mp3")

	r.NoRoute(func(c *gin.Context) {
		c.File("./dist/index.html")
	})

	log.Println("🚀 クイズサーバー起動中: :8080")
	r.Run(":8080")
}
