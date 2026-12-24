package usecase

import (
	"context"
	"log"
	"time"
	"vodda/backend/internal/domain"
)

// NotifyOTP queues the OTP code for every chat linked to the phone number.
func (uc *BotUsecase) NotifyOTP(ctx context.Context, phone, code string) {
	links, err := uc.links.ActiveByPhone(ctx, normalizeMobile(phone), domain.BotProviderBale)
	if err != nil {
		log.Printf("bot otp lookup: %v", err)
		return
	}
	for _, link := range links {
		masked := maskMobile(normalizeMobile(phone))
		d := &domain.BotCardData{
			Title: "کد ورود وُدّا",
			Icon:  "security",
			Rows: [][]string{
				{"🔐 کد ورود شما: ", toFaDigits(code)},
				{"⏳ اعتبار: ", toFa(int64(uc.cfg.OTPExpiration.Minutes())) + " دقیقه"},
				{"📱 شمارهٔ حساب: ", toFaDigits(masked)},
				{"", "کد را فقط در صفحهٔ ورود وُدّا وارد کنید."},
			},
			Footer: "🛡 اگر درخواست کد نداده‌اید، این پیام را نادیده بگیرید؛ حساب شما امن است و هرگز کد را با کسی به اشتراک نگذارید.",
			Buttons: []domain.BotButton{
				{Label: "🆘 پشتیبانی", Section: "support"},
				{Label: "🏠 منوی اصلی", Callback: "menu"},
			},
		}
		text := "کد ورود وُدّا: " + toFaDigits(code) +
			"\nاعتبار: " + toFa(int64(uc.cfg.OTPExpiration.Minutes())) + " دقیقه" +
			"\n\nاگر درخواست کد را نداده‌ای، این پیام را نادیده بگیر."
		uc.enqueueCard(ctx, link.ChatID, domain.BotKindOTP, text, d.Marshal(), nil)
	}
}

// NotifyLogin queues a non-blocking login alert to the user's linked chat.
func (uc *BotUsecase) NotifyLogin(ctx context.Context, userID uint, mobile string) {
	link, err := uc.links.ActiveByUser(ctx, userID, domain.BotProviderBale)
	if err != nil {
		return // بدون پیوند یا خطای جزئی — هشدار ورود اختیاری است.
	}
	masked := maskMobile(mobile)
	d := &domain.BotCardData{
		Title: "هشدار امنیتی — ورود موفق",
		Icon:  "security",
		Rows: [][]string{
			{"✅ وضعیت: ", "ورود موفق به حساب وُدّا"},
			{"📱 شماره: ", toFaDigits(masked)},
			{"🕐 زمان: ", tehranClock(time.Now()) + " به وقت تهران"},
			{"", "اگر خودتان بودید، نگران نباشید و این کارت را بایگانی کنید."},
		},
		Footer: "🛡 اگر خودتان نبودید، سریع اقدام کنید: از اپ خارج شوید و از بخش پشتیبانی وُدّا خبر بدهید تا حساب را امن کنیم.",
		Buttons: []domain.BotButton{
			{Label: "🆘 پشتیبانی", Section: "support"},
			{Label: "🏠 منوی اصلی", Callback: "menu"},
		},
	}
	text := "ورود موفق به حساب وُدّا با شمارهٔ " + masked +
		" در ساعت " + tehranClock(time.Now()) + ".\n" +
		"اگر خودت نبودی، از طریق پشتیبانی وُدّا اطلاع بده."
	uc.enqueueCard(ctx, link.ChatID, domain.BotKindLoginAlert, text, d.Marshal(), nil)
}

// enqueue inserts into the outbox; failures are logged, never fatal — the
// bot layer is strictly best-effort on the backend side.
func (uc *BotUsecase) enqueue(ctx context.Context, chatID, kind, text string, dedup *string) {
	msg := &domain.BotOutbox{
		Provider: domain.BotProviderBale,
		ChatID:   chatID,
		Kind:     kind,
		Text:     text,
		DedupKey: dedup,
	}
	if err := uc.links.Enqueue(ctx, msg); err == domain.ErrDuplicate {
		return
	} else if err != nil {
		log.Printf("bot enqueue: %v", err)
	}
}

// ── صف خروجی (pull توسط سرویس ربات) ──────────────────────────────────────

// BotEvents answers GET /bot/events.
type BotEvents struct {
	Events []outboxItem `json:"events"`
	Cursor uint         `json:"cursor"`
}

type outboxItem struct {
	ID     uint   `json:"id"`
	ChatID string `json:"chat_id"`
	Kind   string `json:"kind"`
	Text   string `json:"text"`
	Data   string `json:"data,omitempty"`
}

func (uc *BotUsecase) Events(ctx context.Context, provider string, cursor uint, limit int) (*BotEvents, error) {
	msgs, err := uc.links.Pending(ctx, provider, cursor, limit)
	if err != nil {
		return nil, err
	}
	events := make([]outboxItem, 0, len(msgs))
	for _, m := range msgs {
		events = append(events, outboxItem{ID: m.ID, ChatID: m.ChatID, Kind: m.Kind, Text: m.Text, Data: m.Data})
	}
	latest := cursor
	if len(msgs) > 0 {
		latest = msgs[len(msgs)-1].ID
	} else if top, err := uc.links.LatestID(ctx, provider); err == nil && top > cursor {
		// صف خالی است ولی شناسه‌ها جلوتر رفته‌اند — کرسر برابر آخرین شناسه.
		latest = top
	} else if err != nil {
		return nil, err
	}
	return &BotEvents{Events: events, Cursor: latest}, nil
}

// Ack marks a batch as sent (or failed) after the bot attempted delivery.
func (uc *BotUsecase) Ack(ctx context.Context, ids []uint, success bool) error {
	status := domain.BotOutboxSent
	if !success {
		status = domain.BotOutboxFailed
	}
	return uc.links.MarkSettled(ctx, ids, status)
}

// ── نشست موقت برای اکشن‌های دوطرفه ───────────────────────────────────────

// BotSession answers POST /bot/session with a short-lived user JWT.
type BotSession struct {
	Token string `json:"token"`
	Name  string `json:"name"`
	Role  string `json:"role"`
}
