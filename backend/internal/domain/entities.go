// Package domain holds the core business entities and repository contracts.
// It has no dependency on any framework or database driver.
package domain

import (
        "strings"
        "time"
)

// Role enumerates account roles.
type Role string

const (
        RoleLearner Role = "learner"
        RoleTeacher Role = "teacher"
        RoleAdmin   Role = "admin"
)

// TeacherStatus enumerates the approval state of a teacher profile.
type TeacherStatus string

const (
        TeacherPending  TeacherStatus = "pending"
        TeacherApproved TeacherStatus = "approved"
        TeacherRejected TeacherStatus = "rejected"
)

// SessionStatus enumerates booking/session lifecycle states.
type SessionStatus string

const (
        SessionPending   SessionStatus = "pending"
        SessionConfirmed SessionStatus = "confirmed"
        SessionDone      SessionStatus = "done"
        SessionCanceled  SessionStatus = "canceled"
        // SessionAwaitingPayment holds a slot while the learner completes the
        // gateway payment. It is invisible to the teacher and expires after a
        // payment window; on a successful callback it becomes pending.
        SessionAwaitingPayment SessionStatus = "awaiting_payment"
)

// Bale-call proposal states — برگزاری جلسه از طریق تماس صوتی/تصویری بله.
// الگوی همان پیشنهاد جابجایی: هر لحظه حداکثر یک پیشنهاد فعال روی جلسه است؛
// طرف پیشنهاددهنده می‌تواند پس بگیرد و طرف مقابل باید پذیرش یا رد کند.
const (
        BaleCallNone     = ""
        BaleCallVoice    = "voice"
        BaleCallVideo    = "video"
        BaleCallPending  = "pending"
        BaleCallAccepted = "accepted"
        BaleCallRejected = "rejected"
        BaleCallCanceled = "canceled"
)

// TxType enumerates wallet transaction kinds.
type TxType string

const (
        TxCharge     TxType = "charge"
        TxSession    TxType = "session"
        TxEarning    TxType = "earning"
        TxWithdrawal TxType = "withdrawal"
        TxCommission TxType = "commission"
        TxAdjust     TxType = "adjust"
)

// WithdrawalStatus enumerates payout request states.
type WithdrawalStatus string

const (
        WithdrawalPending  WithdrawalStatus = "pending"
        WithdrawalPaid     WithdrawalStatus = "paid"
        WithdrawalRejected WithdrawalStatus = "rejected"
)

// User is an account. A user may also have a Teacher profile.
type User struct {
        ID        uint   `gorm:"primaryKey" json:"id"`
        Name      string `gorm:"size:120" json:"name"`
        Mobile    string `gorm:"size:15;uniqueIndex" json:"mobile"`
        Role      Role   `gorm:"size:16;default:learner;index" json:"role"`
        City      string `gorm:"size:80" json:"city"`
        AvatarURL string `gorm:"size:255" json:"avatar_url"`
        Bio       string `gorm:"size:500" json:"bio"`
        Active    bool   `gorm:"default:true" json:"active"`
        Wallet    int64  `gorm:"default:0" json:"wallet"`
        // کارشناس پشتیبانی — هر کاربری که مدیر او را منصوب کند به صندوق
        // پشتیبانی پنل مدیریت دسترسی پیدا می‌کند و به تیکت‌ها پاسخ می‌دهد.
        IsSupportAgent bool `gorm:"default:false;index" json:"is_support_agent"`
        // Google login (کاربران خارج از کشور): pointer columns so NULL never
        // collides in the unique indexes; OTP accounts keep them NULL.
        Email        *string   `gorm:"size:190;uniqueIndex" json:"email,omitempty"`
        GoogleID     *string   `gorm:"size:64;uniqueIndex" json:"-"`
        AuthProvider string    `gorm:"size:16;default:''" json:"auth_provider"`
        CreatedAt    time.Time `json:"created_at"`
        UpdatedAt    time.Time `json:"updated_at"`

        Teacher *Teacher `gorm:"foreignKey:UserID" json:"teacher,omitempty"`
}

// Teacher is the professional profile attached to a teacher-role user.
type Teacher struct {
        ID     uint   `gorm:"primaryKey" json:"id"`
        UserID uint   `gorm:"uniqueIndex" json:"user_id"`
        Field  string `gorm:"size:60" json:"field"`
        Tag    string `gorm:"size:60" json:"tag"`
        Level  string `gorm:"size:30" json:"level"`
        City   string `gorm:"size:80;index" json:"city"`
        Bio    string `gorm:"size:1000" json:"bio"`
        // ── بند ۵ — پروفایل استاد نسخهٔ دو ──
        // Education/Certificates/Languages به‌صورت CSV ذخیره می‌شوند و با
        // Normalize به لیست باز می‌گردند (همان الگوی Skills/SkillList).
        Education       string   `gorm:"size:255;default:''" json:"education"`
        Certificates    string   `gorm:"size:500;default:''" json:"-"`
        CertificateList []string `gorm:"-" json:"certificates"`
        ExperienceYears int      `gorm:"default:0" json:"experience_years"`
        Languages       string   `gorm:"size:120;default:''" json:"-"`
        LanguageList    []string `gorm:"-" json:"languages"`
        IntroVideoURL   string   `gorm:"size:255;default:''" json:"intro_video_url"`
        TeachingStyle   string   `gorm:"size:500;default:''" json:"teaching_style"`
        Skills          string   `gorm:"size:500" json:"-"`
        SkillList       []string `gorm:"-" json:"skills"`
        Price30         int64    `json:"price30"`
        Price60         int64    `json:"price60"`
        Female          bool     `json:"female"`
        Verified        bool     `json:"verified"`
        Available       bool     `gorm:"default:true" json:"available"`
        // InstantEnabled اجازهٔ رزرو فوری (همین لحظه) را می‌دهد؛ وقتی خاموش باشد
        // درخواست‌های فوری و فراخوان‌های فوری به این استاد نمی‌رسند.
        InstantEnabled bool `gorm:"default:false" json:"instant_enabled"`
        // InPersonAddress is the teacher's public meeting address (دفتر، مؤسسه،
        // مسجد…) for جلسات حضوری booked «در محل استاد». Empty means learners can
        // only book this teacher in-person at their own place.
        InPersonAddress string `gorm:"size:255;default:''" json:"in_person_address"`
        // FreeEnabled کلید اصلی جلسات رایگان است؛ وقتی خاموش باشد خدمات صفر
        // تومانی این استاد از تابلوی رایگان حذف و رزرو رایگان بسته می‌شود.
        FreeEnabled bool `gorm:"default:true" json:"free_enabled"`
        // Tier رتبه‌بندی کیفی استاد: "" | "international" (درجه یک/بین‌المللی)
        // | "grade2" | "grade3" — تیک نشان کنار نام استاد از همین تعیین می‌شود.
        Tier   string        `gorm:"size:16;default:''" json:"tier"`
        Status TeacherStatus `gorm:"size:16;default:pending;index" json:"status"`
        // RejectReason آخرین دلیل رد ثبت‌شدهٔ مدیر است؛ فقط برای پروفایل‌های
        // rejected نشان داده می‌شود و با تأیید بعدی پاک می‌گردد تا استاد دقیقاً
        // بداند چه چیزی باید اصلاح کند قبل از ارسال مجدد.
        RejectReason string `gorm:"size:500;default:''" json:"reject_reason,omitempty"`
        // DispatchSeenAt updates whenever the teacher polls the dispatch inbox;
        // it doubles as a lightweight online-presence signal for the فراخوان.
        DispatchSeenAt *time.Time `gorm:"index" json:"dispatch_seen_at,omitempty"`
        Rating         float64    `gorm:"default:0" json:"rating"`
        Reviews        int        `gorm:"default:0" json:"reviews"`
        Sessions       int        `gorm:"default:0" json:"sessions"`
        Followers      int        `gorm:"default:0" json:"followers"`
        CreatedAt      time.Time  `json:"created_at"`
        UpdatedAt      time.Time  `json:"updated_at"`

        User     *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
        Services []Service `gorm:"foreignKey:TeacherID" json:"services,omitempty"`
        Samples  []Sample  `gorm:"foreignKey:TeacherID" json:"samples,omitempty"`
}

// Normalize prepares persistence-backed fields for API/domain use without
// coupling the domain package to a specific ORM lifecycle hook.
func (t *Teacher) Normalize() {
        if t == nil {
                return
        }
        t.SkillList = nil
        for _, skill := range strings.Split(t.Skills, ",") {
                if skill = strings.TrimSpace(skill); skill != "" {
                        t.SkillList = append(t.SkillList, skill)
                }
        }
        // بند ۵ — پروفایل استاد نسخهٔ دو: گواهی‌ها و زبان‌ها هم CSV هستند.
        t.CertificateList = nil
        for _, item := range strings.Split(t.Certificates, ",") {
                if item = strings.TrimSpace(item); item != "" {
                        t.CertificateList = append(t.CertificateList, item)
                }
        }
        t.LanguageList = nil
        for _, item := range strings.Split(t.Languages, ",") {
                if item = strings.TrimSpace(item); item != "" {
                        t.LanguageList = append(t.LanguageList, item)
                }
        }
}

// SessionMode enumerates the hosting style of a session. "" keeps
// legacy behaviour (video class + coordination chat); "voice" is the in-app
// private phone-style call (numbers stay hidden), "text" is the rich chat
// session (text, voice notes, images), "video" is the live video class and
// "in_person" is جلسهٔ حضوری — the meeting happens at a physical location
// (teacher's registered address or the learner's place), never instant.
type SessionMode string

const (
        ModeVoice    SessionMode = "voice"
        ModeText     SessionMode = "text"
        ModeVideo    SessionMode = "video"
        ModeInPerson SessionMode = "in_person"
)

// Service is a bookable offering of a teacher. The title is always sourced
// from the platform's official service catalog (OfficialServiceID); teachers
// cannot invent custom service titles. Mode marks the session offering
// (voice/text/video managed from «خدمات جلسات آنلاین», in_person from
// «خدمات جلسات حضوری»).
type Service struct {
        ID                uint        `gorm:"primaryKey" json:"id"`
        TeacherID         uint        `gorm:"index" json:"teacher_id"`
        OfficialServiceID *uint       `gorm:"index" json:"official_service_id,omitempty"`
        Title             string      `gorm:"size:160" json:"title"`
        Duration          int         `json:"duration"`
        Price             int64       `json:"price"`
        Icon              string      `gorm:"size:30" json:"icon"`
        Active            bool        `gorm:"default:false" json:"active"`
        Mode              SessionMode `gorm:"size:16;default:'';index" json:"mode"`
        Teacher           *Teacher    `gorm:"foreignKey:TeacherID" json:"teacher,omitempty"`
}

// OfficialService is a platform-approved service catalog entry. Teachers can
// only publish bookable services by selecting one of these entries, which
// guarantees every service title on the marketplace is official and verified.
// Mode separates online teaching ("online") from in-person services
// ("in_person" — مراسم تلاوت، ختم، اذان…).
type OfficialService struct {
        ID          uint   `gorm:"primaryKey" json:"id"`
        Category    string `gorm:"size:60;index" json:"category"`
        Title       string `gorm:"size:160" json:"title"`
        Description string `gorm:"size:500" json:"description"`
        Icon        string `gorm:"size:30" json:"icon"`
        SortOrder   int    `json:"sort_order"`
        Active      bool   `gorm:"default:true" json:"active"`
        Mode        string `gorm:"size:16;default:online;index" json:"mode"`
        // RequiresAudio forces reciters to attach a work sample when accepting
        // in-person calls of this entry (quality bar for ceremonies).
        RequiresAudio bool `gorm:"default:false" json:"requires_audio"`
        // GroupCapable marks entries a group of reciters can perform together
        // (ختم گروهی، تواشیح) — reciters_needed > 1 is meaningful.
        GroupCapable bool      `gorm:"default:false" json:"group_capable"`
        CreatedAt    time.Time `json:"created_at"`
        UpdatedAt    time.Time `json:"updated_at"`
}

// FreeServiceCard is one row of the public «خدمات رایگان» board: an active
// zero-price service of a public, approved, verified and available teacher.
type FreeServiceCard struct {
        ServiceID   uint    `json:"service_id"`
        OfficialID  uint    `json:"official_id"`
        Title       string  `json:"title"`
        Icon        string  `json:"icon"`
        Category    string  `json:"category"`
        Duration    int     `json:"duration"`
        TeacherID   uint    `json:"teacher_id"`
        TeacherName string  `json:"teacher_name"`
        AvatarURL   string  `json:"avatar_url"`
        Field       string  `json:"field"`
        Tag         string  `json:"tag"`
        City        string  `json:"city"`
        Level       string  `json:"level"`
        Tier        string  `json:"tier"`
        Female      bool    `json:"female"`
        Rating      float64 `json:"rating"`
        Reviews     int     `json:"reviews"`
        Sessions    int     `json:"sessions"`
}

// Sample is an audio work sample of a teacher.
type Sample struct {
        ID        uint   `gorm:"primaryKey" json:"id"`
        TeacherID uint   `gorm:"index" json:"teacher_id"`
        Title     string `gorm:"size:160" json:"title"`
        Length    string `gorm:"size:12" json:"len"`
        URL       string `gorm:"size:255" json:"url"`
}

// WorkTime is a teacher availability slot template.
type WorkTime struct {
        ID        uint   `gorm:"primaryKey" json:"id"`
        TeacherID uint   `gorm:"index" json:"teacher_id"`
        Weekday   int    `json:"weekday"`
        FromTime  string `gorm:"size:5" json:"from"`
        ToTime    string `gorm:"size:5" json:"to"`
        Active    bool   `gorm:"default:true" json:"active"`
}

// Session is a booked/held session between a learner and teacher.
type Session struct {
        ID          uint          `gorm:"primaryKey" json:"id"`
        LearnerID   uint          `gorm:"index;uniqueIndex:idx_sessions_learner_idem,priority:1" json:"learner_id"`
        TeacherID   uint          `gorm:"index" json:"teacher_id"`
        ServiceID   uint          `gorm:"index" json:"service_id"`
        Title       string        `gorm:"size:160" json:"service"`
        ScheduledAt time.Time     `gorm:"column:scheduled_at;index" json:"scheduled_at"`
        Duration    int           `json:"duration"`
        Price       int64         `json:"price"`
        Status      SessionStatus `gorm:"size:16;default:pending;index" json:"status"`
        Note        string        `gorm:"size:500" json:"note"`
        RejectNote  string        `gorm:"size:255" json:"reject_note"`
        // Instant marks an immediate (جلسهٔ فوری) booking created minutes before
        // its start; such sessions bypass the weekly work-time template.
        Instant bool `gorm:"default:false;index" json:"instant"`
        // ViaDispatch marks sessions born from a فراخوان confirm (ChooseOffer):
        // the teacher already opted in, so instant dispatch sessions are
        // auto-confirmed (gateway settlement included) without a second accept.
        ViaDispatch bool `gorm:"default:false" json:"via_dispatch"`
        // Mode snapshots the hosting style of the booked service (voice/text/
        // video/in_person); empty keeps the legacy video-class behaviour.
        Mode SessionMode `gorm:"size:16;default:''" json:"mode"`
        // In-person sessions snapshot where the meeting happens: "teacher" (at
        // the teacher's registered InPersonAddress) or "learner" (address the
        // learner provided, kept in InPersonAddress). Empty for online sessions.
        InPersonPlace   string `gorm:"size:10;default:''" json:"in_person_place"`
        InPersonAddress string `gorm:"size:255;default:''" json:"in_person_address"`
        // TeacherSeenAt is set the first time the owning teacher views the session
        // (list or detail) — the base of the unseen counter badge.
        TeacherSeenAt *time.Time `gorm:"index" json:"teacher_seen_at,omitempty"`
        // Unseen is a transient response-only flag (never persisted) telling the
        // client this session was unseen at the moment of listing.
        Unseen bool `gorm:"-" json:"unseen,omitempty"`
        // جابجایی زمان جلسه (فاز بند ۱۰) — هر لحظه حداکثر یک پیشنهاد فعال روی
        // جلسه وجود دارد: طرف پیشنهاددهنده آن را می‌تواند پس بگیرد و طرف مقابل
        // تأیید یا رد می‌کند. با تأیید، ScheduledAt به RescheduleNewAt می‌رسد.
        RescheduleNewAt      *time.Time `json:"reschedule_new_at,omitempty"`
        RescheduleProposedAt *time.Time `json:"reschedule_proposed_at,omitempty"`
        RescheduleProposedBy string     `gorm:"size:10;default:''" json:"reschedule_proposed_by"`
        // برگزاری جلسه در بله (تماس صوتی/تصویری پیام‌رسان) — همان الگوی پیشنهاد
        // جابجایی: هر طرف پیشنهاد می‌دهد، طرف مقابل باید پذیرش کند؛ با پذیرش،
        // ربات مخاطب طرف مقابل را برای تماس در بله به هر دو طرف می‌رساند.
        BaleCallKind       string     `gorm:"size:10;default:''" json:"bale_call_kind"`
        BaleCallStatus     string     `gorm:"size:10;default:''" json:"bale_call_status"`
        BaleCallProposedBy string     `gorm:"size:10;default:''" json:"bale_call_proposed_by"`
        BaleCallProposedAt *time.Time `json:"bale_call_proposed_at,omitempty"`
        BaleCallAnsweredAt *time.Time `json:"bale_call_answered_at,omitempty"`
        Rated              bool       `gorm:"default:false" json:"rated"`
        // IdempotencyKey prevents duplicate bookings when a client retries
        // the same request; NULL keeps the composite unique index valid for
        // legacy rows.
        IdempotencyKey     *string    `gorm:"size:128;uniqueIndex:idx_sessions_learner_idem,priority:2" json:"-"`
        CreatedAt          time.Time  `json:"created_at"`
        UpdatedAt          time.Time  `json:"updated_at"`

        Learner *User    `gorm:"foreignKey:LearnerID" json:"learner,omitempty"`
        Teacher *Teacher `gorm:"foreignKey:TeacherID" json:"teacher,omitempty"`
}

// SessionMessage is one persisted chat message exchanged between the learner
// and the teacher of a session to coordinate before/after the live class.
// Text sessions carry the full conversation here: Kind selects text (plain
// body), audio (voice note with DurationMS) or image (MediaURL served from
// /uploads/session-media/).
type SessionMessage struct {
        ID         uint      `gorm:"primaryKey" json:"id"`
        SessionID  uint      `gorm:"index:idx_session_messages_session" json:"session_id"`
        SenderID   uint      `gorm:"index" json:"sender_id"`
        Body       string    `gorm:"size:1000" json:"body"`
        Kind       string    `gorm:"size:12;default:text" json:"kind"`
        MediaURL   string    `gorm:"size:255" json:"media_url,omitempty"`
        DurationMS int       `json:"duration_ms,omitempty"`
        CreatedAt  time.Time `json:"created_at"`
}

// Review is a learner rating + comment for a teacher after a session.
// Alongside the overall 1..5 star it carries three factor scores (بند ۶ —
// امتیازدهی چندعاملی با معیارهای شفاف): کیفیت آموزش، رعایت وقت و تعامل و
// برخورد. Rows created before this change keep 0 (unrated) factors; public
// aggregates ignore them via NULLIF so legacy rows never skew averages.
type Review struct {
        ID               uint      `gorm:"primaryKey" json:"id"`
        SessionID        uint      `gorm:"uniqueIndex" json:"session_id"`
        TeacherID        uint      `gorm:"index" json:"teacher_id"`
        LearnerID        uint      `gorm:"index" json:"learner_id"`
        Rating           int       `json:"rating"`
        QualityScore     int       `gorm:"default:0" json:"quality_score"`
        PunctualityScore int       `gorm:"default:0" json:"punctuality_score"`
        InteractionScore int       `gorm:"default:0" json:"interaction_score"`
        Text             string    `gorm:"size:1000" json:"text"`
        CreatedAt        time.Time `json:"created_at"`

        Learner *User `gorm:"foreignKey:LearnerID" json:"learner,omitempty"`
}

// Transaction is a wallet ledger entry.
type Transaction struct {
        ID        uint      `gorm:"primaryKey" json:"id"`
        UserID    uint      `gorm:"index" json:"user_id"`
        Type      TxType    `gorm:"size:16;index" json:"type"`
        Title     string    `gorm:"size:160" json:"title"`
        Amount    int64     `json:"amount"`
        RefID     uint      `gorm:"index" json:"ref_id"`
        CreatedAt time.Time `gorm:"index" json:"created_at"`
}

// Withdrawal is a teacher payout request.
type Withdrawal struct {
        ID        uint             `gorm:"primaryKey" json:"id"`
        TeacherID uint             `gorm:"index" json:"teacher_id"`
        UserID    uint             `gorm:"index" json:"user_id"`
        Amount    int64            `json:"amount"`
        Card      string           `gorm:"size:32" json:"card"`
        Sheba     string           `gorm:"size:34" json:"sheba"`
        Status    WithdrawalStatus `gorm:"size:16;default:pending;index" json:"status"`
        CreatedAt time.Time        `json:"created_at"`
        UpdatedAt time.Time        `json:"updated_at"`

        User *User `gorm:"foreignKey:UserID" json:"user,omitempty"`
}

// PaymentStatus enumerates gateway order states.
type PaymentStatus string

const (
        PaymentPending PaymentStatus = "pending"
        PaymentPaid    PaymentStatus = "paid"
        PaymentFailed  PaymentStatus = "failed"
)

// PaymentOrder tracks a gateway payment initiated through an external payment
// gateway such as Saman Sep. Amount is stored in Toman; gateways receive the
// Rial equivalent (amount * 10). OrderType selects the settlement path:
// "topup" credits the wallet, "booking" funds a Session whose ID is RefID.
type PaymentOrder struct {
        ID         uint          `gorm:"primaryKey" json:"id"`
        UserID     uint          `gorm:"index;uniqueIndex:idx_payment_orders_user_idem,priority:1" json:"user_id"`
        Gateway    string        `gorm:"size:24;default:saman;index" json:"gateway"`
        OrderType  string        `gorm:"size:16;default:topup;index" json:"order_type"`
        RefID      uint          `gorm:"index" json:"ref_id"`
        ResNum     string        `gorm:"size:64;uniqueIndex" json:"res_num"`
        Token      string        `gorm:"size:64;default:''" json:"-"`
        Amount     int64         `json:"amount"`
        Status     PaymentStatus `gorm:"size:16;index;default:pending" json:"status"`
        RefNum     string        `gorm:"size:64;index" json:"ref_num"`
        TraceNo    string        `gorm:"size:64" json:"trace_no"`
        CardPan    string        `gorm:"size:32" json:"card_pan"`
        FailReason string        `gorm:"size:255" json:"fail_reason"`
        // ReturnPath is the client-chosen landing path for the gateway
        // round-trip. Only validated "/app..." paths are stored (universal
        // app); empty keeps the legacy panel landing for old clients.
        ReturnPath string    `gorm:"size:255;default:''" json:"return_path"`
        // IdempotencyKey prevents duplicate top-up orders when a client
        // retries; NULL keeps the composite unique index valid for legacy
        // rows.
        IdempotencyKey *string `gorm:"size:128;uniqueIndex:idx_payment_orders_user_idem,priority:2" json:"-"`
        CreatedAt  time.Time `gorm:"index" json:"created_at"`
        UpdatedAt  time.Time `json:"updated_at"`
}

// Payment order purposes.
const (
        PaymentOrderTopup    = "topup"
        PaymentOrderBooking  = "booking"
        PaymentOrderCeremony = "ceremony"
)

// OTPCode is a one-time password issued for mobile verification. Code stores a
// keyed digest rather than the user-visible OTP in production code paths.
type OTPCode struct {
        ID        uint      `gorm:"primaryKey" json:"-"`
        Mobile    string    `gorm:"size:15;index" json:"-"`
        Code      string    `gorm:"size:64" json:"-"`
        ExpiresAt time.Time `gorm:"index" json:"-"`
        Consumed  bool      `gorm:"default:false;index" json:"-"`
        CreatedAt time.Time `gorm:"index" json:"-"`
}

// PostStatus enumerates blog article publication states.
type PostStatus string

const (
        PostDraft     PostStatus = "draft"
        PostPublished PostStatus = "published"
)

// Notification is an in-app notification.
type Notification struct {
        ID     uint   `gorm:"primaryKey" json:"id"`
        UserID uint   `gorm:"index" json:"user_id"`
        Title  string `gorm:"size:160" json:"title"`
        Body   string `gorm:"size:500" json:"body"`
        // Type دستهٔ بخش‌محور اعلان برای ادمین است (disputes/withdrawals/support/
        // teachers/services/finance/...) تا پنل مدیریت برای هر بخش کادر و شمارندهٔ
        // رنگی مخصوص خودش را بسازد. برای اعلان‌های عادی خالی است.
        Type      string    `gorm:"size:32;default:'';index" json:"type"`
        Read      bool      `gorm:"default:false;index" json:"read"`
        CreatedAt time.Time `gorm:"index" json:"created_at"`
}

// Post is a blog article authored by the platform team. Content is plain
// text: blank lines separate paragraphs, "## " marks a heading and "- "
// lines render as a list — the web renderer understands exactly this.
type Post struct {
        ID          uint       `gorm:"primaryKey" json:"id"`
        Slug        string     `gorm:"size:190;uniqueIndex" json:"slug"`
        Title       string     `gorm:"size:180" json:"title"`
        Excerpt     string     `gorm:"size:400" json:"excerpt"`
        Content     string     `gorm:"type:text" json:"content"`
        CoverURL    string     `gorm:"size:255" json:"cover_url"`
        Category    string     `gorm:"size:60;index" json:"category"`
        Status      PostStatus `gorm:"size:16;default:draft;index" json:"status"`
        AuthorID    uint       `gorm:"index" json:"author_id"`
        Author      *User      `gorm:"foreignKey:AuthorID" json:"author,omitempty"`
        ReadMinutes int        `gorm:"default:1" json:"read_minutes"`
        Views       int64      `gorm:"default:0" json:"views"`
        PublishedAt *time.Time `gorm:"index" json:"published_at,omitempty"`
        CreatedAt   time.Time  `json:"created_at"`
        UpdatedAt   time.Time  `json:"updated_at"`
}
