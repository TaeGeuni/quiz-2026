package main

import (
	"log"
	"net/http"
	"sort"
	"sync"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

type Question struct {
	ID        int    `json:"id"`
	Title     string `json:"title"`
	OptionA   string `json:"optionA"`
	OptionB   string `json:"optionB"`
	TimeLimit int    `json:"timeLimit"`
}

type Player struct {
	ID       string `json:"id"`
	Nickname string `json:"nickname"`
	Avatar   string `json:"avatar"`
	Score    int    `json:"score"`
}

type VoteResult struct {
	OptionAVoters []string `json:"optionAVoters"`
	OptionBVoters []string `json:"optionBVoters"`
}

type ClientMessage struct {
	Type     string `json:"type"`
	Index    int    `json:"index,omitempty"`
	PlayerID string `json:"playerId,omitempty"`
	Choice   string `json:"choice,omitempty"`
}

type StateSyncMessage struct {
	Type           string      `json:"type"`
	Phase          string      `json:"phase"`
	Players        []Player    `json:"players"`
	Question       *Question   `json:"question"`
	QuestionIndex  int         `json:"questionIndex"`
	TotalQuestions int         `json:"totalQuestions"`
	VoteResult     *VoteResult `json:"voteResult"`
}

// 송년회 밸런스 게임 문제 목록 (자유롭게 수정)
var defaultQuestions = []Question{
	{ID: 1, Title: "一生どちらか一つの季節しか生きられないなら？", OptionA: "🔥 真夏（35℃）", OptionB: "❄️ 真冬（-15℃）", TimeLimit: 10},
	{ID: 2, Title: "会社の福利厚生、どちらか一つ選ぶなら？", OptionA: "💰 年収10%アップ", OptionB: "🏖️ 週休3日制", TimeLimit: 10},
	{ID: 3, Title: "忘年会の二次会、行くならどっち？", OptionA: "🎤 カラオケで盛り上がる", OptionB: "🍻 居酒屋でまったり飲む", TimeLimit: 10},
}

type Hub struct {
	mu         sync.Mutex
	clients    map[*websocket.Conn]bool
	players    map[string]*Player
	votes      map[string]string // 현재 라운드: playerID -> "A" | "B"
	phase      string            // LOBBY, QUESTION, RESULT, FINAL
	qIndex     int
	questions  []Question
	lastResult *VoteResult
}

func NewHub() *Hub {
	return &Hub{
		clients:   make(map[*websocket.Conn]bool),
		players:   make(map[string]*Player),
		votes:     make(map[string]string),
		phase:     "LOBBY",
		qIndex:    0,
		questions: defaultQuestions,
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

func (h *Hub) HandleMessage(msg ClientMessage) {
	h.mu.Lock()
	defer h.mu.Unlock()

	switch msg.Type {
	case "START_QUESTION":
		if msg.Index >= 0 && msg.Index < len(h.questions) {
			h.qIndex = msg.Index
			h.phase = "QUESTION"
			h.votes = make(map[string]string) // 새 라운드 투표 초기화
			h.lastResult = nil
			h.broadcastLocked()
		}

	case "VOTE":
		if h.phase != "QUESTION" || (msg.Choice != "A" && msg.Choice != "B") {
			return
		}
		if _, exists := h.players[msg.PlayerID]; exists {
			h.votes[msg.PlayerID] = msg.Choice
		}

	case "FINISH_QUESTION":
		if h.phase != "QUESTION" {
			return
		}
		res := &VoteResult{
			OptionAVoters: []string{},
			OptionBVoters: []string{},
		}
		var aIDs, bIDs []string

		for pid, choice := range h.votes {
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

		// 다수결 승리자 +100점 (동률이면 양쪽 모두 지급)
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

		h.lastResult = res
		h.phase = "RESULT"
		h.broadcastLocked()

	case "SHOW_FINAL":
		h.phase = "FINAL"
		h.broadcastLocked()

	case "RESET_GAME":
		h.players = make(map[string]*Player) // 기존 참가자 목록 전체 삭제
		h.votes = make(map[string]string)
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
		currentQ = &q
	}

	payload := StateSyncMessage{
		Type:           "STATE_SYNC",
		Phase:          h.phase,
		Players:        players,
		Question:       currentQ,
		QuestionIndex:  h.qIndex,
		TotalQuestions: len(h.questions),
		VoteResult:     h.lastResult,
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

	// Vite 빌드 결과물(dist) 서빙
	r.Static("/assets", "./dist/assets")
	r.StaticFile("/bgm.mp3", "./dist/bgm.mp3") // BGM 파일이 있을 경우

	// React Router(/host, /play) 경로 처리
	r.NoRoute(func(c *gin.Context) {
		c.File("./dist/index.html")
	})

	log.Println("퀴즈 서버 실행 중: :8080")
	r.Run(":8080")
}
