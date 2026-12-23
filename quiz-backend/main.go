package main

import (
	"fmt"
	"log"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

type Question struct {
	ID            int      `json:"id"`
	Type          string   `json:"type"` // "BALANCE" 또는 "ZOOM"
	IsPractice    bool     `json:"isPractice"`
	Difficulty    string   `json:"difficulty,omitempty"` // "Easy", "Normal", "Hard", "Special"
	Title         string   `json:"title"`
	TimeLimit     int      `json:"timeLimit"`
	Options       []string `json:"options,omitempty"`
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

type BalanceOptionResult struct {
	Index   int      `json:"index"`
	Label   string   `json:"label"`
	Voters  []string `json:"voters"`
	Percent int      `json:"percent"`
	Points  int      `json:"points"`
	Rank    int      `json:"rank"`
}

type ZoomCorrectEntry struct {
	PlayerID   string  `json:"playerId"`
	Nickname   string  `json:"nickname"`
	Points     int     `json:"points"`
	ElapsedSec float64 `json:"elapsedSec"`
}

type RoundResult struct {
	BalanceResults []BalanceOptionResult `json:"balanceResults,omitempty"`
	CorrectEntries []ZoomCorrectEntry    `json:"correctEntries,omitempty"`
	DisplayAnswer  string                `json:"displayAnswer,omitempty"`
}

type ClientMessage struct {
	Type     string `json:"type"`
	PlayerID string `json:"playerId,omitempty"`
	Choice   string `json:"choice,omitempty"`
}

type StateSyncMessage struct {
	Type          string       `json:"type"`
	Phase         string       `json:"phase"`
	Players       []Player     `json:"players"`
	Question      *Question    `json:"question"`
	QuestionLabel string       `json:"questionLabel"`
	NextPhaseHint string       `json:"nextPhaseHint"`
	RemainingMs   int64        `json:"remainingMs"`
	RoundResult   *RoundResult `json:"roundResult"`
}

var defaultQuestions = []Question{
	// === 第1ゲーム：バランスゲーム ===
	{
		ID: 1, Type: "BALANCE", IsPractice: true,
		Title:     "【練習】朝ごはんに食べるならどっち？",
		Options:   []string{"🍚 ご飯派", "🍞 パン派"},
		TimeLimit: 10,
	},
	{
		ID: 2, Type: "BALANCE", IsPractice: false,
		Title:     "一生どちらか一つの季節しか生きられないなら？",
		Options:   []string{"🔥 真夏（35℃）", "❄️ 真冬（-15℃）"},
		TimeLimit: 10,
	},
	{
		ID: 3, Type: "BALANCE", IsPractice: false,
		Title:     "人生をリセットできるボタンがあったら？",
		Options:   []string{"🐤 押す", "🐔 押さない"},
		TimeLimit: 10,
	},
	{
		ID: 4, Type: "BALANCE", IsPractice: false,
		Title:     "優先するのは？",
		Options:   []string{"🍚 食欲", "😴 睡眠欲"},
		TimeLimit: 10,
	},
	{
		ID: 5, Type: "BALANCE", IsPractice: false,
		Title:     "もっと好きな方は？",
		Options:   []string{"🐶 犬", "😺 猫"},
		TimeLimit: 10,
	},
	{
		ID: 6, Type: "BALANCE", IsPractice: false,
		Title:     "テンションが上がるのは？",
		Options:   []string{"👯 金曜日", "💸 給料日"},
		TimeLimit: 10,
	},
	{
		ID: 7, Type: "BALANCE", IsPractice: false,
		Title:     "一番大切な人がG（ゴキブリ）になったら？",
		Options:   []string{"🙅 捕る(とる)", "🙆 飼う(かう)"},
		TimeLimit: 10,
	},
	{
		ID: 8, Type: "BALANCE", IsPractice: false,
		Title:     "食べるならどっち？",
		Options:   []string{"🍣 寿司", "🍖 焼肉"},
		TimeLimit: 10,
	},
	{
		ID: 9, Type: "BALANCE", IsPractice: false,
		Title:     "おにぎりの具といえば？",
		Options:   []string{"🐟 鮭", "🫒 梅"},
		TimeLimit: 10,
	},
	{
		ID: 10, Type: "BALANCE", IsPractice: false,
		Title:     "あなたはどっち派？",
		Options:   []string{"🍄‍🟫 きのこの山", "🎍 たけのこの里"},
		TimeLimit: 10,
	},
	{
		ID: 11, Type: "BALANCE", IsPractice: false,
		Title:     "あんこはどっち派？",
		Options:   []string{"🫘 つぶあん", "🍡 こしあん"},
		TimeLimit: 10,
	},
	{
		ID: 12, Type: "BALANCE", IsPractice: false,
		Title:     "告白するなら？",
		Options:   []string{"🙋 自分から", "💌 相手から"},
		TimeLimit: 10,
	},
	{
		ID: 13, Type: "BALANCE", IsPractice: false,
		Title:     "好きなものはいつ食べる？",
		Options:   []string{"🥇 最初に食べる", "🏁 最後に食べる"},
		TimeLimit: 10,
	},
	{
		ID: 14, Type: "BALANCE", IsPractice: false,
		Title:     "普段よく使う生成AIは？",
		Options:   []string{"💬 ChatGPT", "♊ Gemini", "🧑‍✈️ Microsoft Copilot", "✴️ Claude"},
		TimeLimit: 12,
	},
	{
		ID: 15, Type: "BALANCE", IsPractice: false,
		Title:     "普段よく行くコンビニは？",
		Options:   []string{"🏪 セブンイレブン", "🏪 ローソン", "🏪 ファミリーマート", "🏪 ミニストップ"},
		TimeLimit: 12,
	},

	// === 第2ゲーム：ズーム画像クイズ ===
	{
		ID: 16, Type: "ZOOM", IsPractice: true,
		Difficulty:    "Easy",
		Title:         "【練習】この動物は何でしょう？",
		ImageURL:      "/images/cat.jpg",
		ZoomScale:     4.5,
		ZoomOrigin:    "40% 35%",
		Answers:       []string{"猫", "ねこ", "ネコ", "고양이", "cat"},
		DisplayAnswer: "猫 (고양이 / Cat)",
		TimeLimit:     15,
	},

	// --- Easy ---
	{
		ID: 17, Type: "ZOOM", IsPractice: false,
		Difficulty:    "Easy",
		Title:         "このアプリ・ツールは何でしょう？",
		ImageURL:      "/images/rocketchat.jpg",
		ZoomScale:     2.2,
		ZoomOrigin:    "24% 4%",
		Answers:       []string{"rocket.chat", "rocketchat", "rocket chat", "ロケットチャット", "ろけっとちゃっと", "로켓챗", "로켓 챗"},
		DisplayAnswer: "Rocket.Chat (ロケットチャット / 로켓챗)",
		TimeLimit:     15,
	},
	{
		ID: 18, Type: "ZOOM", IsPractice: false,
		Difficulty:    "Easy",
		Title:         "この動物は何でしょう？",
		ImageURL:      "/images/dolphin.jpg",
		ZoomScale:     2.8,
		ZoomOrigin:    "71% 17%",
		Answers:       []string{"イルカ", "いるか", "海豚", "돌고래", "dolphin"},
		DisplayAnswer: "イルカ (돌고래 / Dolphin)",
		TimeLimit:     15,
	},
	{
		ID: 19, Type: "ZOOM", IsPractice: false,
		Difficulty:    "Easy",
		Title:         "この動物は何でしょう？",
		ImageURL:      "/images/panda.jpg",
		ZoomScale:     4.1,
		ZoomOrigin:    "46% 34%",
		Answers:       []string{"パンダ", "ぱんだ", "大熊猫", "판다", "팬더", "판다곰", "panda"},
		DisplayAnswer: "パンダ (판다 / Panda)",
		TimeLimit:     15,
	},

	// --- Normal ---
	{
		ID: 20, Type: "ZOOM", IsPractice: false,
		Difficulty:    "Normal",
		Title:         "この食べ物は何でしょう？",
		ImageURL:      "/images/chestnut.jpg",
		ZoomScale:     4.7,
		ZoomOrigin:    "20% 46%",
		Answers:       []string{"栗", "くり", "クリ", "焼き栗", "やきぐり", "밤", "군밤", "알밤", "chestnut", "marron"},
		DisplayAnswer: "栗 (밤 / Chestnut)",
		TimeLimit:     15,
	},
	{
		ID: 21, Type: "ZOOM", IsPractice: false,
		Difficulty:    "Normal",
		Title:         "このお菓子は何でしょう？",
		ImageURL:      "/images/umaibo.jpg",
		ZoomScale:     3.5,
		ZoomOrigin:    "27% 84%",
		Answers:       []string{"うまい棒", "うまいぼう", "ウマイボウ", "우마이봉", "umaibo"},
		DisplayAnswer: "うまい棒 (우마이봉 / Umaibo)",
		TimeLimit:     15,
	},
	{
		ID: 22, Type: "ZOOM", IsPractice: false,
		Difficulty:    "Normal",
		Title:         "このキャラクターは何でしょう？",
		ImageURL:      "/images/atom.jpg",
		ZoomScale:     2.0,
		ZoomOrigin:    "27% 30%",
		Answers:       []string{"アトム", "あとむ", "鉄腕アトム", "てつわんあとむ", "아톰", "우주소년 아톰", "철완 아톰", "atom", "astro boy", "astroboy"},
		DisplayAnswer: "鉄腕アトム (아톰 / Astro Boy)",
		TimeLimit:     15,
	},

	// --- Hard ---
	{
		ID: 23, Type: "ZOOM", IsPractice: false,
		Difficulty:    "Hard",
		Title:         "このロゴは何でしょう？",
		ImageURL:      "/images/SCT_logo.jpg",
		ZoomScale:     5.0,
		ZoomOrigin:    "0% 34%",
		Answers:       []string{"sct", "SCT", "산와", "산와컴텍", "三和コムテック", "サンワコムテック", "さんわこむてっく", "sanwa comtec", "Sanwa Comtec", "Sanwa comtec"},
		DisplayAnswer: "三和コムテック (SCT / 산와컴텍)",
		TimeLimit:     15,
	},
	// {
	// 	ID: 24, Type: "ZOOM", IsPractice: false,
	// 	Difficulty:    "Hard",
	// 	Title:         "この韓国の漢字（旧字体）、日本語では何でしょう？",
	// 	ImageURL:      "/images/kanji_kr.jpg", // 例: 龜 (日本: 亀)
	// 	ZoomScale:     5.0,
	// 	ZoomOrigin:    "50% 50%",
	// 	Answers:       []string{"龜", "亀", "かめ", "カメ", "거북", "거북이", "turtle", "tortoise"},
	// 	DisplayAnswer: "龜 / 亀・かめ (거북이 / Turtle)",
	// 	TimeLimit:     15,
	// },

	// --- Special ---
	{
		ID: 24, Type: "ZOOM", IsPractice: false,
		Difficulty:    "Special",
		Title:         "【日本料理】この料理は何でしょう？",
		ImageURL:      "/images/takoyaki.jpg",
		ZoomScale:     3.2,
		ZoomOrigin:    "26% 4%",
		Answers:       []string{"たこ焼き", "たこやき", "タコヤキ", "타코야끼", "타코야키", "takoyaki"},
		DisplayAnswer: "たこ焼き (타코야끼 / Takoyaki)",
		TimeLimit:     15,
	},
	{
		ID: 25, Type: "ZOOM", IsPractice: false,
		Difficulty:    "Special",
		Title:         "【韓国料理】この料理は何でしょう？",
		ImageURL:      "/images/bibimbap.avif",
		ZoomScale:     3.2,
		ZoomOrigin:    "26% 4%",
		Answers:       []string{"ビビンバ", "びびんば", "비빔밥", "bibimbap"},
		DisplayAnswer: "ビビンバ (비빔밥 / Bibimbap)",
		TimeLimit:     15,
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
	questionEndAt     time.Time
	roundTimer        *time.Timer
	roundSeq          int
	questions         []Question
	lastResult        *RoundResult
}

func NewHub() *Hub {
	h := &Hub{
		clients:     make(map[*websocket.Conn]bool),
		players:     make(map[string]*Player),
		submissions: make(map[string]Submission),
		phase:       "LOBBY",
		qIndex:      0,
		questions:   defaultQuestions,
	}
	go h.startHeartbeat()
	return h
}

// 25초마다 Ping을 보내 프록시(Caddy)에서 WebSocket이 끊기지 않게 유지
func (h *Hub) startHeartbeat() {
	ticker := time.NewTicker(25 * time.Second)
	defer ticker.Stop()
	for range ticker.C {
		h.mu.Lock()
		for conn := range h.clients {
			conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
			if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				conn.Close()
				delete(h.clients, conn)
			}
		}
		h.mu.Unlock()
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

func getZoomScoreRange(difficulty string) (int, int) {
	switch strings.ToLower(strings.TrimSpace(difficulty)) {
	case "easy":
		return 100, 150
	case "normal":
		return 150, 200
	case "hard", "special":
		return 200, 250
	default:
		return 100, 150
	}
}

func (h *Hub) stopTimerLocked() {
	if h.roundTimer != nil {
		h.roundTimer.Stop()
		h.roundTimer = nil
	}
	h.roundSeq++
}

func (h *Hub) startQuestionLocked() {
	h.stopTimerLocked()
	seq := h.roundSeq

	q := h.questions[h.qIndex]
	h.phase = "QUESTION"
	h.submissions = make(map[string]Submission)
	h.lastResult = nil
	h.questionStartedAt = time.Now()
	h.questionEndAt = h.questionStartedAt.Add(time.Duration(q.TimeLimit) * time.Second)

	// 제한시간 + 0.5초 유예 후 서버가 직접 결과 화면으로 전환
	totalWait := time.Duration(q.TimeLimit)*time.Second + 500*time.Millisecond
	h.roundTimer = time.AfterFunc(totalWait, func() {
		h.mu.Lock()
		defer h.mu.Unlock()
		if h.roundSeq != seq || h.phase != "QUESTION" {
			return
		}
		h.finishQuestionLocked()
	})

	h.broadcastLocked()
}

func (h *Hub) finishQuestionLocked() {
	if h.phase != "QUESTION" {
		return
	}
	h.stopTimerLocked()

	q := h.questions[h.qIndex]
	res := &RoundResult{}

	if q.Type == "BALANCE" {
		k := len(q.Options)
		votersByOpt := make([][]string, k)
		voterIDsByOpt := make([][]string, k)
		for i := 0; i < k; i++ {
			votersByOpt[i] = []string{}
			voterIDsByOpt[i] = []string{}
		}

		totalVotes := 0
		for pid, sub := range h.submissions {
			p, ok := h.players[pid]
			if !ok {
				continue
			}
			idx, err := strconv.Atoi(sub.Choice)
			if err != nil || idx < 0 || idx >= k {
				continue
			}
			votersByOpt[idx] = append(votersByOpt[idx], p.Nickname)
			voterIDsByOpt[idx] = append(voterIDsByOpt[idx], pid)
			totalVotes++
		}

		maxCount, minCount := -1, math.MaxInt
		for i := 0; i < k; i++ {
			c := len(votersByOpt[i])
			if c > maxCount {
				maxCount = c
			}
			if c < minCount {
				minCount = c
			}
		}

		results := make([]BalanceOptionResult, k)
		for i := 0; i < k; i++ {
			count := len(votersByOpt[i])
			rank := 1
			for j := 0; j < k; j++ {
				if len(votersByOpt[j]) > count {
					rank++
				}
			}

			percent := 0
			if totalVotes > 0 {
				percent = int(math.Round(float64(count) / float64(totalVotes) * 100))
			}

			points := 0
			if !q.IsPractice && totalVotes > 0 {
				if maxCount == minCount || k <= 1 {
					points = 100
				} else if count == minCount {
					points = 0
				} else {
					r := rank - 1
					points = int(math.Round(float64(k-1-r)/float64(k-1)*20)) * 5
				}
			}

			if points > 0 {
				for _, pid := range voterIDsByOpt[i] {
					h.players[pid].Score += points
				}
			}

			results[i] = BalanceOptionResult{
				Index:   i,
				Label:   q.Options[i],
				Voters:  votersByOpt[i],
				Percent: percent,
				Points:  points,
				Rank:    rank,
			}
		}
		res.BalanceResults = results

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
					minPts, maxPts := getZoomScoreRange(q.Difficulty)
					ratio := (limit - elapsed) / limit
					earned = minPts + int(math.Round(ratio*float64(maxPts-minPts)))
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

		sort.Slice(res.CorrectEntries, func(i, j int) bool {
			return res.CorrectEntries[i].ElapsedSec < res.CorrectEntries[j].ElapsedSec
		})
	}

	h.lastResult = res
	h.phase = "RESULT"
	h.broadcastLocked()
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
			h.startQuestionLocked()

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

			if prevType != nextType {
				h.phase = "INTRO"
				h.broadcastLocked()
			} else {
				h.startQuestionLocked()
			}
		}

	case "VOTE":
		if h.phase != "QUESTION" {
			return
		}
		if _, exists := h.players[msg.PlayerID]; !exists {
			return
		}
		q := h.questions[h.qIndex]
		if q.Type == "BALANCE" {
			idx, err := strconv.Atoi(msg.Choice)
			if err == nil && idx >= 0 && idx < len(q.Options) {
				h.submissions[msg.PlayerID] = Submission{
					Choice:      msg.Choice,
					SubmittedAt: time.Now(),
				}
			}
		} else if q.Type == "ZOOM" && strings.TrimSpace(msg.Choice) != "" {
			h.submissions[msg.PlayerID] = Submission{
				Choice:      msg.Choice,
				SubmittedAt: time.Now(),
			}
		}

	case "FINISH_QUESTION":
		// 호스트가 조기 마감 버튼을 눌렀을 때 수동 마감
		h.finishQuestionLocked()

	case "RESET_GAME":
		h.stopTimerLocked()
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

	var remainingMs int64 = 0
	if h.phase == "QUESTION" {
		rem := time.Until(h.questionEndAt).Milliseconds()
		if rem > 0 {
			remainingMs = rem
		}
	}

	payload := StateSyncMessage{
		Type:          "STATE_SYNC",
		Phase:         h.phase,
		Players:       players,
		Question:      currentQ,
		QuestionLabel: h.getQuestionLabelLocked(),
		NextPhaseHint: h.getNextPhaseHintLocked(),
		RemainingMs:   remainingMs,
		RoundResult:   h.lastResult,
	}

	for conn := range h.clients {
		conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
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
