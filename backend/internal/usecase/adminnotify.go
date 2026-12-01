package usecase

import (
	"context"

	"vodda/backend/internal/domain"
)

// NotifyAdmins fans one operational event out to every active admin account.
// Used for live admin notifications (ثبت‌نام، تراکنش‌ها، رزروها، …) so the
// platform owner sees what happens in the admin panel from inside the app,
// regardless of the learner/teacher mode they are currently in. Titles are
// prefixed with «مدیریت:» so the mobile client can classify them (see
// CallAlertBar) and route taps to the admin panel.
func NotifyAdmins(ctx context.Context, notifs domain.NotificationRepository, users domain.UserRepository, title, body string) {
	NotifyAdminsTyped(ctx, notifs, users, "", title, body)
}

// NotifyAdminsTyped همان NotifyAdmins است با فیلد Type بخش‌محور؛ پنل مدیریت و
// ربات بله با همین برچسب برای هر بخش (اختلاف، برداشت، پشتیبانی، …) کادر رنگی و
// شمارندهٔ ناخواندهٔ مخصوص می‌سازند.
func NotifyAdminsTyped(ctx context.Context, notifs domain.NotificationRepository, users domain.UserRepository, adminType, title, body string) {
	if notifs == nil || users == nil {
		return
	}
	ids, err := users.AdminIDs(ctx)
	if err != nil {
		return
	}
	for _, id := range ids {
		_ = notifs.Create(ctx, &domain.Notification{
			UserID: id, Title: clampRunes(title, 160), Body: clampRunes(body, 500), Type: adminType,
		})
	}
}

// clampRunes trims a string to at most max runes (UTF-8 aware) — the
// Notification columns are sized (title:160, body:500) and an oversized body
// would make MySQL reject the insert and silently drop the notification.
func clampRunes(s string, max int) string {
	if len([]rune(s)) <= max {
		return s
	}
	return string([]rune(s)[:max])
}
