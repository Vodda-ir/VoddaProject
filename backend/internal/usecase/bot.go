package usecase

import (
        "context"
        "encoding/json"
        "fmt"
        "log"
        "strconv"
        "strings"
        "time"

        "vodda/backend/internal/config"
        "vodda/backend/internal/domain"
        "vodda/backend/internal/platform/token"
)

// BotNotifier is the optional hook the auth flow uses to deliver OTP codes
// and login alerts through messenger bots (بله first). Delivery failures
// must never block the auth flow itself.
type BotNotifier interface {
        NotifyOTP(ctx context.Context, phone, code string)
        NotifyLogin(ctx context.Context, userID uint, mobile string)
}

// BotUsecase implements account linking, the pull-based outbox, OTP/login
// delivery, session reminders and the bot digest for messenger services.
// The bot service (ops/bale-bot) polls /bot/events with a cursor and sends
// the stored texts, so all wording stays server-side.
type BotUsecase struct {
        links    domain.BotLinkRepository
        users    domain.UserRepository
        teachers domain.TeacherRepository
        sessions domain.SessionRepository
        notifs   domain.NotificationRepository
        tokens   *token.Manager
        cfg      *config.Config
}

// NewBotUsecase wires the bot usecase. notifications may be nil.
func NewBotUsecase(
        links domain.BotLinkRepository,
        users domain.UserRepository,
        teachers domain.TeacherRepository,
        sessions domain.SessionRepository,
        notifs domain.NotificationRepository,
        tokens *token.Manager,
        cfg *config.Config,
) *BotUsecase {
        return &BotUsecase{
                links: links, users: users, teachers: teachers,
                sessions: sessions, notifs: notifs, tokens: tokens, cfg: cfg,
        }
}

// Ensure BotUsecase satisfies the auth hook interface.
var _ BotNotifier = (*BotUsecase)(nil)

// ── رندر متن ─────────────────────────────────────────────────────────────

// tehranZone is fixed at +03:30 — Iran has had no DST since 2022.
func tehranZone() *time.Location { return time.FixedZone("Asia/Tehran", 3*3600+30*60) }

var faDigits = [...]rune{'۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'}

// toFaDigits maps ASCII digits in a string to Persian digits.
func toFaDigits(s string) string {
        b := []rune(s)
        for i, r := range b {
                if r >= '0' && r <= '9' {
                        b[i] = faDigits[r-'0']
                }
        }
        return string(b)
}

func toFa(v int64) string {
        return toFaDigits(fmt.Sprintf("%d", v))
}

func tehranClock(t time.Time) string {
        in := t.In(tehranZone())
        return toFaDigits(fmt.Sprintf("%02d:%02d", in.Hour(), in.Minute()))
}

// ── پیوند حساب ───────────────────────────────────────────────────────────

// BotLinkResult is the answer of POST /bot/link.
type BotLinkResult struct {
        Status string `json:"status"` // linked | user_not_found
        Name   string `json:"name,omitempty"`
        Role   string `json:"role,omitempty"`
}

// Link binds a messenger chat to the account owning the phone number.
func (uc *BotUsecase) Link(ctx context.Context, provider, chatID, phone string) (*BotLinkResult, error) {
        provider = strings.TrimSpace(provider)
        chatID = strings.TrimSpace(chatID)
        phone = normalizeMobile(phone)
        if provider == "" || chatID == "" || !validMobile(phone) {
                return nil, domain.ErrValidation
        }
        user, err := uc.users.ByMobile(ctx, phone)
        if err == domain.ErrNotFound {
                return &BotLinkResult{Status: "user_not_found"}, nil
        }
        if err != nil {
                return nil, err
        }
        if !user.Active {
                return &BotLinkResult{Status: "user_not_found"}, nil
        }
        link := &domain.BotLink{UserID: user.ID, Provider: provider, ChatID: chatID, Phone: phone}
        if err := uc.links.UpsertLink(ctx, link); err != nil {
                return nil, err
        }
        log.Printf("bot link: provider=%s user=%d chat=%s", provider, user.ID, chatID)
        return &BotLinkResult{Status: "linked", Name: displayName(user), Role: string(user.Role)}, nil
}

// Unlink disconnects a chat.
func (uc *BotUsecase) Unlink(ctx context.Context, provider, chatID string) error {
        if strings.TrimSpace(provider) == "" || strings.TrimSpace(chatID) == "" {
                return domain.ErrValidation
        }
        return uc.links.RevokeChat(ctx, provider, chatID)
}

// BotLookup answers GET /bot/lookup/:chatID.
type BotLookup struct {
        Linked bool   `json:"linked"`
        UserID uint   `json:"user_id,omitempty"`
        Name   string `json:"name,omitempty"`
        Role   string `json:"role,omitempty"`
}

func (uc *BotUsecase) Lookup(ctx context.Context, provider, chatID string) (*BotLookup, error) {
        link, err := uc.links.ActiveByChat(ctx, provider, chatID)
        if err == domain.ErrNotFound {
                return &BotLookup{Linked: false}, nil
        }
        if err != nil {
                return nil, err
        }
        user, err := uc.users.ByID(ctx, link.UserID)
        if err != nil || user == nil || !user.Active {
                // Link points to a gone/deactivated account — drop it.
                _ = uc.links.RevokeChat(ctx, provider, chatID)
                return &BotLookup{Linked: false}, nil
        }
        return &BotLookup{Linked: true, UserID: user.ID, Name: displayName(user), Role: string(user.Role)}, nil
}

// ── خروجی OTP و اعلان ورود (قلاب احراز هویت) ─────────────────────────────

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

func (uc *BotUsecase) SessionToken(ctx context.Context, provider, chatID string) (*BotSession, error) {
        link, err := uc.links.ActiveByChat(ctx, provider, chatID)
        if err == domain.ErrNotFound {
                return nil, domain.ErrForbidden
        }
        if err != nil {
                return nil, err
        }
        user, err := uc.users.ByID(ctx, link.UserID)
        if err != nil || user == nil || !user.Active {
                return nil, domain.ErrForbidden
        }
        tkn, err := uc.tokens.Generate(user.ID, user.Role)
        if err != nil {
                return nil, err
        }
        return &BotSession{Token: tkn, Name: displayName(user), Role: string(user.Role)}, nil
}

// ── یادآور جلسات (تیکر سراسری) ───────────────────────────────────────────

// RemindersSweep runs every minute from the server ticker and queues the
// 24h/1h reminders for confirmed sessions. Dedup keys make it idempotent.
// The same sweep drives the morning digest and the weekly teacher report.
func (uc *BotUsecase) RemindersSweep(ctx context.Context) error {
        now := time.Now().UTC()

        if err := uc.sweepWindow(ctx, now.Add(time.Hour), now.Add(24*time.Hour), "24h",
                "یادآوری جلسه وُدّا"); err != nil {
                return err
        }
        if err := uc.sweepWindow(ctx, now, now.Add(time.Hour), "1h",
                "جلسهٔ وُدّا نزدیک است"); err != nil {
                return err
        }
        if err := uc.DailyDigestSweep(ctx, now); err != nil {
                log.Printf("bot daily digest: %v", err)
        }
        return uc.WeeklyReportSweep(ctx, now)
}

func (uc *BotUsecase) sweepWindow(ctx context.Context, from, to time.Time, window, headline string) error {
        sessions, err := uc.sessions.UpcomingBetween(ctx, from, to)
        if err != nil {
                return err
        }
        for _, s := range sessions {
                for _, userID := range []uint{s.LearnerID, s.TeacherID} {
                        link, err := uc.links.ActiveByUser(ctx, userID, domain.BotProviderBale)
                        if err != nil || link == nil {
                                continue
                        }
                        dedup := fmt.Sprintf("bot_reminder_%s_%d_%d", window, s.ID, link.ID)
                        role := "قرآن‌آموز"
                        isTeacher := s.TeacherID == userID
                        if isTeacher {
                                role = "استاد"
                        }
                        appURL := "https://app.vodda.ir/app/sessions"
                        text := headline +
                                "\nجلسهٔ «" + s.Title + "»" +
                                "\nنقش شما: " + role +
                                "\nساعت شروع: " + tehranClock(s.ScheduledAt) + " (به وقت تهران)" +
                                "\n\nورود به کلاس از اپ وُدّا: " + appURL
                        d := &domain.BotCardData{
                                Title: headline,
                                Icon:  "sessions",
                                Rows: [][]string{
                                        {"📖 جلسه: ", s.Title},
                                        {"🆔 کد جلسه: ", toFa(int64(s.ID))},
                                        {"👤 نقش شما: ", role},
                                        {"🕐 ساعت شروع: ", toFaDigits(s.ScheduledAt.In(tehranZone()).Format("15:04")) + " (تهران)"},
                                        {"", "راهنما: اتاق کلاس ۱۵ دقیقه پیش از شروع باز می‌شود؛ چند دقیقه زودتر آماده باشید."},
                                },
                                Footer: "🎥 ورود از اپ وُدّا → جلسات → همین جلسه. اگر مشکل در برگزاری داشتید، کمکِ جلسهٔ فوری و تماس تصویری بله در دسترس است.",
                                Buttons: []domain.BotButton{
                                        {Label: "🎥 ورود به کلاس", URL: appURL},
                                        {Label: "🆘 مشکل در برگزاری؟", Callback: fmt.Sprintf("vcask:%d", s.ID)},
                                },
                        }
                        uc.enqueueCard(ctx, link.ChatID, domain.BotKindSessionReminder, text, d.Marshal(), &dedup)
                }
        }
        return nil
}

// SessionTokenForUser issues the standard short-lived user JWT (mini app).
func (uc *BotUsecase) SessionTokenForUser(ctx context.Context, user *domain.User) (string, error) {
        if user == nil || !user.Active {
                return "", domain.ErrForbidden
        }
        return uc.tokens.Generate(user.ID, user.Role)
}

// UserName exports the display-name helper for HTTP handlers.
func (uc *BotUsecase) UserName(u *domain.User) string {
        if u == nil {
                return ""
        }
        return displayName(u)
}

// ── خلاصهٔ حساب برای «حساب من» ربات ──────────────────────────────────────

type BotDigestUpcoming struct {
        ID          uint   `json:"id"`
        Title       string `json:"title"`
        ScheduledAt string `json:"scheduled_at"`
        Status      string `json:"status"`
}

type BotDigest struct {
        Name                string              `json:"name"`
        Role                string              `json:"role"`
        WalletBalance       *int64              `json:"wallet_balance,omitempty"`
        UnseenRequests      int                 `json:"unseen_requests,omitempty"`
        UnreadNotifications int                 `json:"unread_notifications,omitempty"`
        Upcoming            []BotDigestUpcoming `json:"upcoming,omitempty"`
}

func (uc *BotUsecase) Digest(ctx context.Context, provider, chatID string) (*BotDigest, error) {
        link, err := uc.links.ActiveByChat(ctx, provider, chatID)
        if err == domain.ErrNotFound {
                return nil, domain.ErrForbidden
        }
        if err != nil {
                return nil, err
        }
        user, err := uc.users.ByID(ctx, link.UserID)
        if err != nil || user == nil || !user.Active {
                return nil, domain.ErrForbidden
        }

        digest := &BotDigest{Name: displayName(user), Role: string(user.Role)}
        balance := user.Wallet
        digest.WalletBalance = &balance

        // اعلان‌های نخوانده (روی آخرین ۳۰ مورد).
        if uc.notifs != nil {
                notes, err := uc.notifs.ForUser(ctx, user.ID, 30)
                if err == nil {
                        for i := range notes {
                                if !notes[i].Read {
                                        digest.UnreadNotifications++
                                }
                        }
                }
        }

        now := time.Now().UTC()
        if user.Role == domain.RoleTeacher && uc.teachers != nil {
                if t, err := uc.teachers.ByUserID(ctx, user.ID); err == nil && t != nil {
                        pending, err := uc.sessions.ForTeacher(ctx, t.ID, []domain.SessionStatus{domain.SessionPending})
                        if err == nil {
                                digest.UnseenRequests = len(pending)
                        }
                }
        }

        sessions, err := uc.sessions.ForLearner(ctx, user.ID, "upcoming")
        if err == nil {
                for _, s := range sessions {
                        if !s.ScheduledAt.After(now) {
                                continue
                        }
                        digest.Upcoming = append(digest.Upcoming, BotDigestUpcoming{
                                ID:          s.ID,
                                Title:       s.Title,
                                ScheduledAt: s.ScheduledAt.Format("2006-01-02T15:04Z"),
                                Status:      string(s.Status),
                        })
                        if len(digest.Upcoming) == 3 {
                                break
                        }
                }
        }
        return digest, nil
}

// displayName falls back to a masked mobile when the user has no name yet.
func displayName(u *domain.User) string {
        name := strings.TrimSpace(u.Name)
        if name != "" {
                return name
        }
        if u.Mobile != "" {
                return maskMobile(u.Mobile)
        }
        return "کاربر وُدّا"
}

// ── موتور گزارش‌محور (فاز B) ─────────────────────────────────────────────
// هر رویداد حساب — جلسات، مالی، فراخوان، پشتیبانی — به‌صورت کارت ساخت‌یافته
// به صف بله می‌رود؛ کاربر از «تنظیمات» کدام دسته‌ها را می‌خواهد انتخاب می‌کند.

// kindCategory maps outbox kinds to a prefs category ("" = always allowed).
var kindCategory = map[string]string{
        domain.BotKindOTP:             "otp",
        domain.BotKindLoginAlert:      "otp",
        domain.BotKindSessionRequest:  "sessions",
        domain.BotKindSessionDecided:  "sessions",
        domain.BotKindSessionDone:     "sessions",
        domain.BotKindSessionReminder: "sessions",
        domain.BotKindVCFallback:      "sessions",
        domain.BotKindDailyDigest:     "sessions",
        domain.BotKindWeeklyReport:    "sessions",
        domain.BotKindPayment:         "financial",
        domain.BotKindWallet:          "financial",
        domain.BotKindSettlement:      "financial",
        domain.BotKindDispatch:        "dispatch",
        domain.BotKindCeremony:        "dispatch",
        domain.BotKindSupport:         "support",
}

func parsePrefs(raw string) map[string]bool {
        if raw == "" {
                return nil
        }
        var m map[string]bool
        if err := json.Unmarshal([]byte(raw), &m); err != nil {
                return nil
        }
        return m
}

func allowedByPrefs(prefs map[string]bool, kind string) bool {
        cat, ok := kindCategory[kind]
        if !ok || cat == "" {
                return true
        }
        if len(prefs) == 0 {
                return true
        }
        v, present := prefs[cat]
        return !present || v
}

// NotifyCard is the public fanout hook: renders the card into the outbox of
// every active Bale link of the user. Best-effort and pref-gated.
func (uc *BotUsecase) NotifyCard(ctx context.Context, userID uint, kind string, d *domain.BotCardData) {
        link, err := uc.links.ActiveByUser(ctx, userID, domain.BotProviderBale)
        if err != nil || link == nil {
                return
        }
        if !allowedByPrefs(parsePrefs(link.Prefs), kind) {
                return
        }
        text := fallbackTextOf(d)
        uc.enqueueCard(ctx, link.ChatID, kind, text, d.Marshal(), nil)
}

func fallbackTextOf(d *domain.BotCardData) string {
        if d == nil {
                return ""
        }
        var b strings.Builder
        if d.Title != "" {
                b.WriteString(d.Title)
                b.WriteString("\n")
        }
        for _, r := range d.Rows {
                if len(r) == 0 {
                        b.WriteString("\n")
                        continue
                }
                if len(r) == 1 {
                        b.WriteString(r[0])
                } else {
                        b.WriteString(strings.TrimSpace(r[0]) + " " + r[1])
                }
                b.WriteString("\n")
        }
        return strings.TrimSpace(b.String())
}

func (uc *BotUsecase) enqueueCard(ctx context.Context, chatID, kind, text, data string, dedup *string) {
        msg := &domain.BotOutbox{
                Provider: domain.BotProviderBale,
                ChatID:   chatID,
                Kind:     kind,
                Text:     text,
                Data:     data,
                DedupKey: dedup,
        }
        if err := uc.links.Enqueue(ctx, msg); err == domain.ErrDuplicate {
                return
        } else if err != nil {
                log.Printf("bot enqueue: %v", err)
        }
}

// ── اتصال با لینک عمق (بدون اشتراک شماره) ────────────────────────────────

const scopeBotLink = "botlink"
const scopeBotVC = "botvc"
const scopeBotMini = "botmini"

// DeepLinkToken issues a short one-time-ish token for the app → Bale linking
// deep link (ble.ir/<bot>?start=LNK-<token>).
func (uc *BotUsecase) DeepLinkToken(ctx context.Context, userID uint) (string, error) {
        user, err := uc.users.ByID(ctx, userID)
        if err != nil || user == nil || !user.Active {
                return "", domain.ErrForbidden
        }
        return uc.tokens.GenerateScoped(scopeBotLink, fmt.Sprintf("%d", userID), 15*time.Minute)
}

// LinkTokenResult mirrors BotLinkResult for the token-based link.
type LinkTokenResult struct {
        Status string `json:"status"`
        Name   string `json:"name,omitempty"`
        Role   string `json:"role,omitempty"`
}

// LinkByChatToken binds a chat using an LNK- deep link token.
func (uc *BotUsecase) LinkByChatToken(ctx context.Context, token, chatID string) (*LinkTokenResult, error) {
        if strings.TrimSpace(token) == "" || strings.TrimSpace(chatID) == "" {
                return nil, domain.ErrValidation
        }
        ref, err := uc.tokens.VerifyScoped(scopeBotLink, token)
        if err != nil {
                return nil, domain.ErrUnauthorized
        }
        uid, err := strconv.ParseUint(ref, 10, 64)
        if err != nil {
                return nil, domain.ErrValidation
        }
        user, err := uc.users.ByID(ctx, uint(uid))
        if err != nil || user == nil || !user.Active {
                return &LinkTokenResult{Status: "user_not_found"}, nil
        }
        link := &domain.BotLink{UserID: user.ID, Provider: domain.BotProviderBale, ChatID: chatID, Phone: user.Mobile}
        if err := uc.links.UpsertLink(ctx, link); err != nil {
                return nil, err
        }
        log.Printf("bot link-token: user=%d chat=%s", user.ID, chatID)
        return &LinkTokenResult{Status: "linked", Name: displayName(user), Role: string(user.Role)}, nil
}

// MyLinkStatus answers GET /bot/my-link for the app UI.
type MyLinkStatus struct {
        Linked bool `json:"linked"`
}

func (uc *BotUsecase) MyLinkStatus(ctx context.Context, userID uint) (*MyLinkStatus, error) {
        link, err := uc.links.ActiveByUser(ctx, userID, domain.BotProviderBale)
        if err != nil || link == nil {
                return &MyLinkStatus{Linked: false}, nil
        }
        return &MyLinkStatus{Linked: true}, nil
}

// ── تنظیمات گزارش‌ها ──────────────────────────────────────────────────────

type BotPrefs struct {
        Prefs map[string]bool `json:"prefs"`
}

func (uc *BotUsecase) GetPrefs(ctx context.Context, chatID string) (*BotPrefs, error) {
        link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
        if err == domain.ErrNotFound {
                return &BotPrefs{Prefs: map[string]bool{}}, nil
        }
        if err != nil {
                return nil, err
        }
        return &BotPrefs{Prefs: normalizePrefs(parsePrefs(link.Prefs))}, nil
}

func normalizePrefs(m map[string]bool) map[string]bool {
        out := map[string]bool{
                "sessions": true, "financial": true, "dispatch": true, "support": true, "otp": true,
        }
        for k, v := range m {
                if _, ok := out[k]; ok {
                        out[k] = v
                }
        }
        return out
}

func (uc *BotUsecase) SetPrefs(ctx context.Context, chatID string, prefs map[string]bool) error {
        link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
        if err != nil {
                if err == domain.ErrNotFound {
                        return domain.ErrForbidden
                }
                return err
        }
        raw, err := json.Marshal(normalizePrefs(prefs))
        if err != nil {
                return domain.ErrInternal
        }
        return uc.links.UpdatePrefs(ctx, link.ID, string(raw))
}

// ── مینی‌اپ ───────────────────────────────────────────────────────────────

type BotMiniSession struct {
        Token string `json:"token"`
        Role  string `json:"role"`
}

// MiniSession issues a short-lived scoped token for the Bale mini app of a
// linked chat.
func (uc *BotUsecase) MiniSession(ctx context.Context, chatID string) (*BotMiniSession, error) {
        link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
        if err != nil || link == nil {
                return nil, domain.ErrForbidden
        }
        user, err := uc.users.ByID(ctx, link.UserID)
        if err != nil || user == nil || !user.Active {
                return nil, domain.ErrForbidden
        }
        tkn, err := uc.tokens.GenerateScoped(scopeBotMini, fmt.Sprintf("%d", user.ID), 15*time.Minute)
        if err != nil {
                return nil, err
        }
        return &BotMiniSession{Token: tkn, Role: string(user.Role)}, nil
}

// MiniSessionForUser issues the same token for the app-initiated mini link.
func (uc *BotUsecase) MiniSessionForUser(ctx context.Context, userID uint) (*BotMiniSession, error) {
        user, err := uc.users.ByID(ctx, userID)
        if err != nil || user == nil || !user.Active {
                return nil, domain.ErrForbidden
        }
        tkn, err := uc.tokens.GenerateScoped(scopeBotMini, fmt.Sprintf("%d", user.ID), 15*time.Minute)
        if err != nil {
                return nil, err
        }
        return &BotMiniSession{Token: tkn, Role: string(user.Role)}, nil
}

// ResolveMiniToken verifies a botmini token and returns the user.
func (uc *BotUsecase) ResolveMiniToken(ctx context.Context, tokenStr string) (*domain.User, error) {
        ref, err := uc.tokens.VerifyScoped(scopeBotMini, tokenStr)
        if err != nil {
                return nil, domain.ErrUnauthorized
        }
        uid, err := strconv.ParseUint(ref, 10, 64)
        if err != nil {
                return nil, domain.ErrValidation
        }
        user, err := uc.users.ByID(ctx, uint(uid))
        if err != nil || user == nil || !user.Active {
                return nil, domain.ErrForbidden
        }
        return user, nil
}

// ── جلسهٔ فوری (واسطه‌گری تماس تصویری بله) ────────────────────────────────

// BotVCToken is the answer of POST /bot/vc-token (bot) and /bot/vc-link (app).
type BotVCToken struct {
        Token string `json:"token"`
}

// VCTokenForChat issues a vc token for the linked chat after verifying the
// linked user is a party of the session.
func (uc *BotUsecase) VCTokenForChat(ctx context.Context, chatID string, sessionID uint) (*BotVCToken, error) {
        link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
        if err != nil || link == nil {
                return nil, domain.ErrForbidden
        }
        return uc.vcTokenForUser(ctx, link.UserID, sessionID)
}

// VCTokenForUser issues a vc token for an authenticated app user.
func (uc *BotUsecase) VCTokenForUser(ctx context.Context, userID, sessionID uint) (*BotVCToken, error) {
        return uc.vcTokenForUser(ctx, userID, sessionID)
}

func (uc *BotUsecase) vcTokenForUser(ctx context.Context, userID, sessionID uint) (*BotVCToken, error) {
        s, err := uc.sessions.ByID(ctx, sessionID)
        if err != nil || s == nil {
                return nil, domain.ErrNotFound
        }
        if !uc.isSessionParty(ctx, s, userID) {
                return nil, domain.ErrForbidden
        }
        tkn, err := uc.tokens.GenerateScoped(scopeBotVC, fmt.Sprintf("%d:%d", sessionID, userID), 20*time.Minute)
        if err != nil {
                return nil, err
        }
        return &BotVCToken{Token: tkn}, nil
}

func (uc *BotUsecase) isSessionParty(ctx context.Context, s *domain.Session, userID uint) bool {
        if s.LearnerID == userID {
                return true
        }
        if uc.teachers != nil {
                if t, err := uc.teachers.ByID(ctx, s.TeacherID); err == nil && t != nil && t.UserID == userID {
                        return true
                }
        }
        return false
}

// BotVCContext is the mediation payload resolved from a VC- deep link.
type BotVCContext struct {
        Session struct {
                ID          uint   `json:"id"`
                Title       string `json:"title"`
                ScheduledAt string `json:"scheduled_at"`
        } `json:"session"`
        Requester struct {
                Name  string `json:"name"`
                Phone string `json:"phone"`
                Role  string `json:"role"`
        } `json:"requester"`
        Other struct {
                Name  string `json:"name"`
                Phone string `json:"phone"`
                Role  string `json:"role"`
        } `json:"other"`
}

// VCContext resolves the mediation context and alerts the other party
// (if linked) so both sides know the video call is being handled in Bale.
func (uc *BotUsecase) VCContext(ctx context.Context, tokenStr string) (*BotVCContext, error) {
        ref, err := uc.tokens.VerifyScoped(scopeBotVC, tokenStr)
        if err != nil {
                return nil, domain.ErrUnauthorized
        }
        parts := strings.SplitN(ref, ":", 2)
        if len(parts) != 2 {
                return nil, domain.ErrValidation
        }
        sessionID, err1 := strconv.ParseUint(parts[0], 10, 64)
        requesterID, err2 := strconv.ParseUint(parts[1], 10, 64)
        if err1 != nil || err2 != nil {
                return nil, domain.ErrValidation
        }
        s, err := uc.sessions.ByID(ctx, uint(sessionID))
        if err != nil || s == nil {
                return nil, domain.ErrNotFound
        }
        if !uc.isSessionParty(ctx, s, uint(requesterID)) {
                return nil, domain.ErrForbidden
        }

        ctxOut := &BotVCContext{}
        ctxOut.Session.ID = s.ID
        ctxOut.Session.Title = s.Title
        ctxOut.Session.ScheduledAt = s.ScheduledAt.Format("2006-01-02T15:04Z")

        requester, err := uc.users.ByID(ctx, uint(requesterID))
        if err != nil || requester == nil {
                return nil, domain.ErrForbidden
        }
        teacher, err := uc.teachers.ByID(ctx, s.TeacherID)
        teacherUserID := uint(0)
        if err == nil && teacher != nil {
                teacherUserID = teacher.UserID
        }

        reqID := uint(requesterID)

        var learnerUser, teacherUser *domain.User
        if l, err := uc.users.ByID(ctx, s.LearnerID); err == nil && l != nil {
                learnerUser = l
        }
        if teacherUserID != 0 {
                if t, err := uc.users.ByID(ctx, teacherUserID); err == nil && t != nil {
                        teacherUser = t
                }
        }
        var requesterUser, otherUser *domain.User
        if reqID == s.LearnerID {
                requesterUser, otherUser = learnerUser, teacherUser
        } else {
                requesterUser, otherUser = teacherUser, learnerUser
        }
        if requesterUser == nil {
                return nil, domain.ErrForbidden
        }
        ctxOut.Requester.Name = displayName(requesterUser)
        ctxOut.Requester.Phone = requesterUser.Mobile
        ctxOut.Requester.Role = "استاد"
        if requesterUser.ID == s.LearnerID {
                ctxOut.Requester.Role = "قرآن‌آموز"
        }
        if otherUser != nil {
                ctxOut.Other.Name = displayName(otherUser)
                ctxOut.Other.Phone = otherUser.Mobile
                ctxOut.Other.Role = "استاد"
                if otherUser.ID == s.LearnerID {
                        ctxOut.Other.Role = "قرآن‌آموز"
                }
        }

        // اعلان به طرف مقابل (اگر متصل باشد): کارت جلسهٔ فوری با مخاطب درخواست‌دهنده
        if otherUser != nil && otherUser.ID != reqID && otherUser.ID != 0 {
                if link, err := uc.links.ActiveByUser(ctx, otherUser.ID, domain.BotProviderBale); err == nil && link != nil {
                        d := &domain.BotCardData{
                                Title: "درخواست جلسهٔ فوری",
                                Icon:  "vc",
                                Rows: [][]string{
                                        {"🎥 جلسه: ", s.Title},
                                        {"🕐 زمان: ", tehranFullTime(s.ScheduledAt)},
                                        {"👤 درخواست‌دهنده: ", displayName(requesterUser)},
                                        {fmt.Sprintf("%s گفتگو و تماس تصویری بله با «%s»:", iconForRole(ctxOut.Requester.Role), displayName(requesterUser)), ""},
                                        {"📱 ", toFaDigits(requesterUser.Mobile)},
                                        {"", "کارت مخاطب در پیام بعدی ارسال می‌شود؛ روی آن بزنید و تماس تصویری بگیرید."},
                                },
                                Footer: "اگر مشکل ادامه داشت، پشتیبانی وُدّا فوری پیگیری می‌کند.",
                                Buttons: []domain.BotButton{
                                        {Label: "🎥 تلاش اتاق جلسه", URL: "https://app.vodda.ir/app/sessions"},
                                        {Label: "🆘 پشتیبانی", Section: "support"},
                                },
                        }
                        uc.enqueueCard(ctx, link.ChatID, domain.BotKindVCFallback, fallbackTextOf(d), d.Marshal(), nil)
                }
        }
        return ctxOut, nil
}

func iconForRole(role string) string {
        if role == "استاد" {
                return "👨‍🏫"
        }
        return "👩‍🎓"
}

// tehranFullTime renders a session time as a readable Tehran string.
func tehranFullTime(t time.Time) string {
        return toFaDigits(t.In(tehranZone()).Format("02/01 15:04"))
}

// ── خلاصهٔ صبحگاهی و گزارش هفتگی ──────────────────────────────────────────

// DailyDigestSweep queues the morning digest for every linked user who has
// sessions today. Runs minute-gated at 08:00 Tehran.
func (uc *BotUsecase) DailyDigestSweep(ctx context.Context, now time.Time) error {
        tz := tehranZone()
        lt := now.In(tz)
        if lt.Hour() != 8 {
                return nil
        }
        dayStart := time.Date(lt.Year(), lt.Month(), lt.Day(), 0, 0, 0, 0, tz)
        dayEnd := dayStart.Add(24 * time.Hour)
        links, err := uc.links.ActiveLinks(ctx, domain.BotProviderBale, 2000)
        if err != nil {
                return err
        }
        for _, link := range links {
                dedup := fmt.Sprintf("bot_daily_%s_%d_%d", dayStart.Format("2006-01-02"), link.ID, link.UserID)
                user, err := uc.users.ByID(ctx, link.UserID)
                if err != nil || user == nil || !user.Active {
                        continue
                }
                if !allowedByPrefs(parsePrefs(link.Prefs), domain.BotKindDailyDigest) {
                        continue
                }
                var rows [][]string
                if user.Role == domain.RoleTeacher && uc.teachers != nil {
                        if t, err := uc.teachers.ByUserID(ctx, user.ID); err == nil && t != nil {
                                if sess, err := uc.sessions.ForTeacher(ctx, t.ID, []domain.SessionStatus{
                                        domain.SessionConfirmed, domain.SessionPending,
                                }); err == nil {
                                        for _, s := range sess {
                                                if s.ScheduledAt.Before(dayEnd) && s.ScheduledAt.After(dayStart) {
                                                        rows = append(rows,
                                                                []string{"📅 ", fmt.Sprintf("%s — %s", s.Title, tehranFullTime(s.ScheduledAt))},
                                                                []string{"🟡 وضعیت: ", sessionStatusFa(string(s.Status))},
                                                        )
                                                }
                                        }
                                }
                                if pending, err := uc.sessions.ForTeacher(ctx, t.ID, []domain.SessionStatus{domain.SessionPending}); err == nil {
                                        n := 0
                                        for _, s := range pending {
                                                if s.ScheduledAt.After(now) {
                                                        n++
                                                }
                                        }
                                        if n > 0 {
                                                rows = append(rows, []string{"📥 درخواست‌های بی‌پاسخ: ", toFa(int64(n))})
                                        }
                                }
                        }
                }
                if user.Role != domain.RoleTeacher {
                        if sess, err := uc.sessions.ForLearner(ctx, user.ID, "upcoming"); err == nil {
                                for _, s := range sess {
                                        if s.ScheduledAt.Before(dayEnd) && s.ScheduledAt.After(dayStart) {
                                                rows = append(rows,
                                                        []string{"📅 ", fmt.Sprintf("%s — %s", s.Title, tehranFullTime(s.ScheduledAt))},
                                                        []string{"🟡 وضعیت: ", sessionStatusFa(string(s.Status))},
                                                )
                                        }
                                }
                        }
                }
                if len(rows) == 0 {
                        continue
                }
                d := &domain.BotCardData{
                        Title:  "برنامهٔ امروز شما",
                        Icon:   "today",
                        Rows:   rows,
                        Footer: "یادآور ۲۴ ساعت و ۱ ساعت پیش از هر جلسه هم ارسال می‌شود.",
                }
                section := "sessions"
                if user.Role == domain.RoleTeacher {
                        section = "t_sessions"
                }
                d.Buttons = []domain.BotButton{
                        {Label: "📅 جلسات من", Section: section},
                        {Label: "🏠 منوی اصلی", Callback: "menu"},
                }
                uc.enqueueCard(ctx, link.ChatID, domain.BotKindDailyDigest, fallbackTextOf(d), d.Marshal(), &dedup)
        }
        return nil
}

// WeeklyReportSweep queues the teacher weekly report on Sundays 09:00 Tehran.
func (uc *BotUsecase) WeeklyReportSweep(ctx context.Context, now time.Time) error {
        tz := tehranZone()
        lt := now.In(tz)
        if lt.Hour() != 9 || lt.Weekday() != time.Sunday {
                return nil
        }
        weekStart := lt.AddDate(0, 0, -7)
        links, err := uc.links.ActiveLinks(ctx, domain.BotProviderBale, 2000)
        if err != nil {
                return err
        }
        for _, link := range links {
                dedup := fmt.Sprintf("bot_weekly_%s_%d_%d", lt.Format("2006-01-02"), link.ID, link.UserID)
                user, err := uc.users.ByID(ctx, link.UserID)
                if err != nil || user == nil || !user.Active {
                        continue
                }
                if user.Role != domain.RoleTeacher || uc.teachers == nil {
                        continue
                }
                if !allowedByPrefs(parsePrefs(link.Prefs), domain.BotKindWeeklyReport) {
                        continue
                }
                t, err := uc.teachers.ByUserID(ctx, user.ID)
                if err != nil || t == nil {
                        continue
                }
                done, err := uc.sessions.ForTeacher(ctx, t.ID, []domain.SessionStatus{domain.SessionDone})
                if err != nil {
                        continue
                }
                count := 0
                earned := int64(0)
                for _, s := range done {
                        if s.ScheduledAt.After(weekStart) {
                                count++
                                earned += s.Price - s.Price*int64(uc.cfg.PlatformCommissionPercent)/100
                        }
                }
                rows := [][]string{
                        {"✅ جلسات انجام‌شده: ", toFa(int64(count))},
                        {"💰 درآمد هفته: ", fmt.Sprintf("%s تومان", toFaDigits(comma(earned)))},
                        {"💳 موجودی کیف پول: ", fmt.Sprintf("%s تومان", toFaDigits(comma(user.Wallet)))},
                }
                d := &domain.BotCardData{
                        Title:  "گزارش هفتگی استاد",
                        Icon:   "stats",
                        Rows:   rows,
                        Footer: "بازگشت سرمایهٔ هفتهٔ شما؛ وُدّا همراه شماست.",
                        Buttons: []domain.BotButton{
                                {Label: "💳 کیف پول", Section: "wallet"},
                                {Label: "📥 درخواست‌ها", Section: "t_inbox"},
                        },
                }
                uc.enqueueCard(ctx, link.ChatID, domain.BotKindWeeklyReport, fallbackTextOf(d), d.Marshal(), &dedup)
        }
        return nil
}

func sessionStatusFa(s string) string {
        switch domain.SessionStatus(s) {
        case domain.SessionPending:
                return "در انتظار تأیید"
        case domain.SessionAwaitingPayment:
                return "در انتظار پرداخت"
        case domain.SessionConfirmed:
                return "تأییدشده"
        case domain.SessionDone:
                return "انجام‌شده"
        case domain.SessionCanceled:
                return "لغوشده"
        }
        return s
}

func comma(n int64) string {
        s := fmt.Sprintf("%d", n)
        if len(s) <= 3 {
                return s
        }
        var out []string
        for len(s) > 3 {
                out = append([]string{s[len(s)-3:]}, out...)
                s = s[:len(s)-3]
        }
        out = append([]string{s}, out...)
        return strings.Join(out, ",")
}
