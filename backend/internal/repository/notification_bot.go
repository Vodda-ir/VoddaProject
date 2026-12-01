package repository

// notification_bot.go — دکوراتور NotificationRepository که هر اعلان درون‌اپ
// را هم‌زمان به‌صورت کارت ساخت‌یافته به صف بله (BotOutbox) می‌فرستد.
// این لایهٔ تنها نقطهٔ اتصال همهٔ گزارش‌های پلتفرم (جلسات، مالی، تسویه،
// فراخوان، پشتیبانی، چالش، مراسم، مدیریت) به پیام‌رسان است — بدون تغییر
// در هیچ usecase. خطاها هرگز جریان اصلی را نمی‌شکنند (best-effort).

import (
	"context"
	"encoding/json"
	"log"
	"strings"

	"vodda/backend/internal/domain"
)

type botFanoutNotifications struct {
	base  domain.NotificationRepository
	links domain.BotLinkRepository
}

// NewBotFanoutNotifications wraps a NotificationRepository and mirrors every
// created notification to the Bale outbox of the recipient (if linked).
func NewBotFanoutNotifications(
	base domain.NotificationRepository,
	links domain.BotLinkRepository,
) domain.NotificationRepository {
	return &botFanoutNotifications{base: base, links: links}
}

func (w *botFanoutNotifications) Create(ctx context.Context, n *domain.Notification) error {
	if err := w.base.Create(ctx, n); err != nil {
		return err
	}
	w.fanout(ctx, n)
	return nil
}

func (w *botFanoutNotifications) ForUser(ctx context.Context, userID uint, limit int) ([]domain.Notification, error) {
	return w.base.ForUser(ctx, userID, limit)
}

func (w *botFanoutNotifications) MarkRead(ctx context.Context, userID, id uint) error {
	return w.base.MarkRead(ctx, userID, id)
}

// adminSectionIcons maps the section-oriented admin notification Type to the
// bot icon key (EMO table of the bot renderer). Type is set by NotifyAdminsTyped.
var adminSectionIcons = map[string]string{
	"disputes":    "disputes",
	"withdrawals": "withdrawals",
	"support":     "support",
	"teachers":    "teachers",
	"services":    "services",
	"finance":     "finance",
	"users":       "users",
	"sessions":    "sessions",
	"challenges":  "challenges",
	"blog":        "blog",
}

// adminNoticeOf classifies an admin-targeted notification: either the usecase
// stamped an explicit Type, or the legacy «مدیریت:» title prefix marks it.
func adminNoticeOf(n *domain.Notification) (string, bool) {
	if n.Type != "" {
		return n.Type, true
	}
	if strings.HasPrefix(n.Title, "مدیریت:") {
		return "admin", true
	}
	return "", false
}

func (w *botFanoutNotifications) fanout(ctx context.Context, n *domain.Notification) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("bot fanout panic: %v", r)
		}
	}()
	if n == nil || n.UserID == 0 {
		return
	}
	link, err := w.links.ActiveByUser(ctx, n.UserID, domain.BotProviderBale)
	if err != nil || link == nil {
		return
	}

	title := n.Title
	icon := "notif"
	kind := domain.BotKindNotification
	buttons := []domain.BotButton{
		{Label: "🔔 اعلان‌ها", Section: "notifs"},
		{Label: "🏠 منوی اصلی", Callback: "menu"},
	}
	footer := ""

	// پیام‌های بخش‌محور مدیریت — کادر 🛡️ متمایز با آیکونِ بخش، تا ادمین در دلِ
	// اعلان‌های معمولی حساب‌های دیگر، پیام مدیریت را در یک نگاه تشخیص دهد.
	if section, isAdmin := adminNoticeOf(n); isAdmin {
		title = strings.TrimPrefix(strings.TrimPrefix(n.Title, "مدیریت:"), " ")
		if title == "" {
			title = "پیام مدیریت"
		}
		kind = domain.BotKindAdminNotice
		icon = "admin"
		if mapped, ok := adminSectionIcons[section]; ok {
			icon = mapped
		}
		footer = "🛡 این پیام برای حساب مدیریت شماست — از دکمهٔ زیر وارد پنل مدیریت شوید."
		buttons = []domain.BotButton{
			{Label: "🛡 پنل مدیریت", Section: "admin"},
			{Label: "🔔 اعلان‌ها", Section: "notifs"},
			{Label: "🏠 منوی اصلی", Callback: "menu"},
		}
	}

	d := &domain.BotCardData{
		Title:   title,
		Icon:    icon,
		Rows:    [][]string{{"📝 ", n.Body}},
		Footer:  footer,
		Buttons: buttons,
	}
	raw, _ := json.Marshal(d)
	msg := &domain.BotOutbox{
		Provider: domain.BotProviderBale,
		ChatID:   link.ChatID,
		Kind:     kind,
		Text:     n.Title + "\n" + n.Body,
		Data:     string(raw),
	}
	if err := w.links.Enqueue(ctx, msg); err != nil && err != domain.ErrDuplicate {
		log.Printf("bot fanout enqueue: %v", err)
	}
}
