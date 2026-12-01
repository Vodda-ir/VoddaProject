package usecase

// ── برگزاری جلسه در بله (تماس صوتی/تصویری پیام‌رسان) ──────────────────────
//
// جریان کامل دوطرفه با پذیرش اجباری طرف مقابل (الگوی همان پیشنهاد جابجایی):
//   ۱) هر طرف (هنرجو یا استاد) برای جلسهٔ در انتظار/تأییدشده پیشنهاد می‌دهد.
//   ۲) طرف مقابل باید پذیرش یا رد کند — از اپ یا از دکمه‌های کارت در بله.
//   ۳) با پذیرش، ربات مخاطب طرف مقابل را به چت هر دو طرف می‌فرستد تا تماس
//      صوتی/تصویری بله با یک لمس شروع شود؛ هر دو طرف از همهٔ مراحل مطلع می‌شوند.
//   ۴) پیشنهاددهنده می‌تواند پیشنهاد در انتظار را پس بگیرد.
//
// وضعیت روی خود Session ذخیره می‌شود (حداکثر یک پیشنهاد فعال در هر لحظه) و
// کارت‌ها از همان صف خروجی ربات (BotOutbox) می‌روند؛ متن‌ها همه سمت سرورند.

import (
	"context"
	"fmt"
	"log"
	"time"

	"vodda/backend/internal/domain"
)

// BaleCallStatusView is the answer of GET /sessions/:id/bale-call — the
// current proposal state for the session screen.
type BaleCallStatusView struct {
	Kind       string `json:"kind"`
	Status     string `json:"status"`
	ProposedBy string `json:"proposed_by"`
	ProposedAt string `json:"proposed_at,omitempty"`
	AnsweredAt string `json:"answered_at,omitempty"`
}

// baleCallKindLabel maps the proposal kind to its Persian wording.
func baleCallKindLabel(kind string) string {
	if kind == domain.BaleCallVideo {
		return "تماس تصویری بله"
	}
	return "تماس صوتی بله"
}

// baleCallKindIcon picks the card icon per kind.
func baleCallKindIcon(kind string) string {
	if kind == domain.BaleCallVideo {
		return "🎥"
	}
	return "📞"
}

// baleCallPeer returns the session party view of a user (name/phone/role).
func (uc *BotUsecase) baleCallPeer(u *domain.User, s *domain.Session) (name, phone, role string) {
	if u == nil {
		return "طرف مقابل", "", "قرآن‌آموز"
	}
	name = displayName(u)
	phone = u.Mobile
	role = "قرآن‌آموز"
	if u.ID != s.LearnerID {
		role = "استاد"
	}
	return name, phone, role
}

// baleCallTeacherUser resolves the teacher account of a session (nil-safe).
func (uc *BotUsecase) baleCallTeacherUser(ctx context.Context, s *domain.Session) *domain.User {
	if uc.teachers == nil {
		return nil
	}
	teacher, err := uc.teachers.ByID(ctx, s.TeacherID)
	if err != nil || teacher == nil || teacher.UserID == 0 {
		return nil
	}
	user, err := uc.users.ByID(ctx, teacher.UserID)
	if err != nil {
		return nil
	}
	return user
}

// baleCallOtherID resolves the session counterpart user id of userID.
func (uc *BotUsecase) baleCallOtherID(ctx context.Context, s *domain.Session, userID uint) uint {
	if userID == s.LearnerID {
		if teacherUser := uc.baleCallTeacherUser(ctx, s); teacherUser != nil {
			return teacherUser.ID
		}
		return 0
	}
	return s.LearnerID
}

// baleCallRoleOf maps a user id to its session role label.
func baleCallRoleOf(s *domain.Session, userID uint) string {
	if userID == s.LearnerID {
		return "learner"
	}
	return "teacher"
}

// baleCallReset clears the proposal fields of a session. "rejected" and
// "canceled" keep kind/proposer for the follow-up cards; "" wipes everything
// so a fresh proposal starts clean.
func baleCallReset(s *domain.Session, status string) {
	s.BaleCallStatus = status
	if status == domain.BaleCallNone {
		s.BaleCallKind = domain.BaleCallNone
		s.BaleCallProposedBy = domain.BaleCallNone
		s.BaleCallProposedAt = nil
		s.BaleCallAnsweredAt = nil
	}
}

// BaleCallForUser returns the current proposal state of a session for the
// session screen (polling included).
func (uc *BotUsecase) BaleCallForUser(ctx context.Context, userID, sessionID uint) (*BaleCallStatusView, error) {
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil || s == nil {
		return nil, domain.ErrNotFound
	}
	if !uc.isSessionParty(ctx, s, userID) {
		return nil, domain.ErrForbidden
	}
	view := &BaleCallStatusView{
		Kind:       s.BaleCallKind,
		Status:     s.BaleCallStatus,
		ProposedBy: s.BaleCallProposedBy,
	}
	if s.BaleCallProposedAt != nil {
		view.ProposedAt = s.BaleCallProposedAt.Format(time.RFC3339)
	}
	if s.BaleCallAnsweredAt != nil {
		view.AnsweredAt = s.BaleCallAnsweredAt.Format(time.RFC3339)
	}
	return view, nil
}

// ProposeBaleCall lets either party propose holding the session in Bale
// (voice or video). The other side must accept before anything happens.
func (uc *BotUsecase) ProposeBaleCall(ctx context.Context, userID, sessionID uint, kind string) (*domain.Session, error) {
	if kind != domain.BaleCallVoice && kind != domain.BaleCallVideo {
		return nil, domain.ErrValidation
	}
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil || s == nil {
		return nil, domain.ErrNotFound
	}
	if !uc.isSessionParty(ctx, s, userID) {
		return nil, domain.ErrForbidden
	}
	if s.Status != domain.SessionPending && s.Status != domain.SessionConfirmed {
		return nil, domain.ErrConflict
	}
	// فقط یک پیشنهاد فعال؛ پس از رد/پس‌گرفتن می‌توان دوباره پیشنهاد داد.
	if s.BaleCallStatus == domain.BaleCallPending {
		return nil, domain.ErrConflict
	}
	proposer, err := uc.users.ByID(ctx, userID)
	if err != nil || proposer == nil || !proposer.Active {
		return nil, domain.ErrForbidden
	}

	now := time.Now()
	s.BaleCallKind = kind
	s.BaleCallStatus = domain.BaleCallPending
	s.BaleCallProposedBy = baleCallRoleOf(s, userID)
	s.BaleCallProposedAt = &now
	s.BaleCallAnsweredAt = nil
	if err := uc.sessions.Update(ctx, s); err != nil {
		return nil, err
	}

	pName, _, pRole := uc.baleCallPeer(proposer, s)
	kindLabel := baleCallKindLabel(kind)
	kindIcon := baleCallKindIcon(kind)

	// اعلان درون‌اپ + کارت ربات به طرف مقابل — با دکمه‌های پذیرش/رد
	otherID := uc.baleCallOtherID(ctx, s, userID)
	if otherUser := uc.userOrNil(ctx, otherID); otherUser != nil && otherUser.ID != userID {
		uc.notifyInApp(ctx, otherUser.ID, "درخواست برگزاری جلسه در بله",
			fmt.Sprintf("%s (%s) پیشنهاد کرده جلسهٔ «%s» از طریق %s برگزار شود؛ در جزئیات جلسه پذیرش یا رد کنید.", pName, pRole, s.Title, kindLabel))
		uc.notifyBaleCallCard(ctx, otherUser.ID, &domain.BotCardData{
			Title: "درخواست برگزاری جلسه در بله",
			Icon:  "vc",
			Rows: [][]string{
				{fmt.Sprintf("%s نوع تماس: %s", kindIcon, kindLabel)},
				{fmt.Sprintf("%s جلسه: %s ( #%s )", "📖", s.Title, toFaDigits(fmt.Sprintf("%d", s.ID)))},
				{fmt.Sprintf("%s زمان: %s", "🕐", tehranFullTime(s.ScheduledAt))},
				{fmt.Sprintf("%s پیشنهاددهنده: %s ( %s )", "👤", pName, pRole)},
				{fmt.Sprintf("%s %s پیشنهاد کرده این جلسه از طریق %s برگزار شود.", "📝", pName, kindLabel)},
				{"", "با پذیرش، مخاطب طرف مقابل برای تماس در بله به هر دو طرف ارسال می‌شود."},
			},
			Footer: "پاسخِ سریع‌تر، شانس برگزاری به‌موقع جلسه را بالا می‌برد.",
			Buttons: []domain.BotButton{
				{Label: "✅ پذیرش", Callback: fmt.Sprintf("bcall:acc:%d", s.ID)},
				{Label: "❌ رد", Callback: fmt.Sprintf("bcall:rej:%d", s.ID)},
			},
		})
	}

	// تأیید ثبت پیشنهاد به پیشنهاددهنده + امکان پس گرفتن
	uc.notifyInApp(ctx, userID, "پیشنهاد جلسه در بله ثبت شد",
		fmt.Sprintf("پیشنهاد %s برای جلسهٔ «%s» به %s ارسال شد؛ پس از پذیرش، مخاطب‌ها به هر دو طرف می‌رسد.", kindLabel, s.Title, pRole))
	uc.notifyBaleCallCard(ctx, userID, &domain.BotCardData{
		Title: "پیشنهاد شما ثبت شد",
		Icon:  "vc",
		Rows: [][]string{
			{fmt.Sprintf("%s پیشنهاد %s برای جلسهٔ «%s» به %s ارسال شد.", "📨", kindLabel, s.Title, pRole)},
			{fmt.Sprintf("%s پس از پذیرش طرف مقابل، کارت مخاطب او برای تماس در بله به چت شما می‌آید.", "⏳")},
			{fmt.Sprintf("%s اگر نظرتان تغییر کرد، پیشنهاد را پس بگیرید.", "🚫")},
		},
		Footer: "تماس صوتی و تصویری بله رایگان است.",
		Buttons: []domain.BotButton{
			{Label: "🚫 پس گرفتن پیشنهاد", Callback: fmt.Sprintf("bcall:wd:%d", s.ID)},
		},
	})
	return s, nil
}

// ProposeBaleCallByChat is the bot-side propose (callback from session card).
func (uc *BotUsecase) ProposeBaleCallByChat(ctx context.Context, chatID string, sessionID uint, kind string) (*domain.Session, error) {
	link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
	if err != nil || link == nil {
		return nil, domain.ErrForbidden
	}
	return uc.ProposeBaleCall(ctx, link.UserID, sessionID, kind)
}

// RespondBaleCall lets the NON-proposer accept or reject the active proposal.
// On accept, both parties receive the other side's contact for a Bale call.
func (uc *BotUsecase) RespondBaleCall(ctx context.Context, userID, sessionID uint, accept bool) (*domain.Session, error) {
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil || s == nil {
		return nil, domain.ErrNotFound
	}
	if !uc.isSessionParty(ctx, s, userID) {
		return nil, domain.ErrForbidden
	}
	if s.BaleCallStatus != domain.BaleCallPending || s.BaleCallProposedBy == "" {
		return nil, domain.ErrConflict
	}
	role := baleCallRoleOf(s, userID)
	if s.BaleCallProposedBy == role {
		return nil, domain.ErrForbidden
	}
	responder, err := uc.users.ByID(ctx, userID)
	if err != nil || responder == nil || !responder.Active {
		return nil, domain.ErrForbidden
	}

	now := time.Now()
	kindLabel := baleCallKindLabel(s.BaleCallKind)
	kindIcon := baleCallKindIcon(s.BaleCallKind)

	if !accept {
		s.BaleCallAnsweredAt = &now
		baleCallReset(s, domain.BaleCallRejected)
		if err := uc.sessions.Update(ctx, s); err != nil {
			return nil, err
		}
		proposerID := uc.baleCallProposerIDFromField(ctx, s)
		rName, _, rRole := uc.baleCallPeer(responder, s)
		uc.notifyInApp(ctx, proposerID, "پیشنهاد جلسه در بله رد شد",
			fmt.Sprintf("%s (%s) پیشنهاد برگزاری جلسهٔ «%s» در بله را رد کرد؛ جلسه طبق برنامهٔ قبلی در اتاق وُدّا برگزار می‌شود.", rName, rRole, s.Title))
		uc.notifyBaleCallCard(ctx, proposerID, &domain.BotCardData{
			Title: "پیشنهاد جلسه در بله رد شد",
			Icon:  "vc",
			Rows: [][]string{
				{fmt.Sprintf("%s %s (%s) پیشنهاد %s را برای جلسهٔ «%s» رد کرد.", "❌", rName, rRole, kindLabel, s.Title)},
				{fmt.Sprintf("%s جلسه طبق برنامهٔ قبلی در اتاق وُدّا برگزار می‌شود.", "📝")},
				{fmt.Sprintf("%s اگر اتاق جلسه مشکل داشت، پشتیبانی وُدّا فوری پیگیری می‌کند.", "🆘")},
			},
			Footer:  "می‌توانید هر زمان پیشنهاد تازه‌ای بدهید.",
			Buttons: []domain.BotButton{{Label: "🆘 پشتیبانی", Section: "support"}},
		})
		return s, nil
	}

	s.BaleCallAnsweredAt = &now
	s.BaleCallStatus = domain.BaleCallAccepted
	if err := uc.sessions.Update(ctx, s); err != nil {
		return nil, err
	}

	// طرفِ مقابلِ هر نفر، همان طرف دیگر جلسه است: پیشنهاددهنده مخاطبِ
	// پذیرنده را می‌گیرد و پذیرنده مخاطبِ پیشنهاددهنده را.
	proposerID := uc.baleCallProposerIDFromField(ctx, s)
	rName, rPhone, rRole := uc.baleCallPeer(responder, s)
	proUser := uc.userOrNil(ctx, proposerID)
	proName, proPhone, proRole := uc.baleCallPeer(proUser, s)

	acceptRows := func(otherName, otherRole string) [][]string {
		rows := [][]string{{fmt.Sprintf("%s برگزاری جلسه در بله پذیرفته شد؛ %s (%s) آمادهٔ تماس است.", "✅", otherName, otherRole)}}
		rows = append(rows,
			[]string{fmt.Sprintf("%s نوع تماس: %s", kindIcon, kindLabel)},
			[]string{fmt.Sprintf("%s جلسه: %s ( #%s )", "📖", s.Title, toFaDigits(fmt.Sprintf("%d", s.ID)))},
			[]string{fmt.Sprintf("%s زمان: %s", "🕐", tehranFullTime(s.ScheduledAt))},
			[]string{fmt.Sprintf("%s کارت مخاطب «%s» در پیام بعدی ارسال می‌شود؛ روی آن بزنید تا چت او در بله باز شود.", "📱", otherName)},
			[]string{fmt.Sprintf("%s از دکمهٔ تماس در بله، تماس را شروع کنید.", kindIcon)},
		)
		return rows
	}

	if proposerID != 0 && proposerID != userID {
		uc.notifyInApp(ctx, proposerID, "پیشنهاد جلسه در بله پذیرفته شد",
			fmt.Sprintf("%s (%s) پذیرفت؛ کارت مخاطب او برای %s در ربات بله ارسال شد.", rName, rRole, kindLabel))
		uc.notifyBaleCallCard(ctx, proposerID, &domain.BotCardData{
			Title:   "پیشنهاد شما پذیرفته شد",
			Icon:    "vc",
			Rows:    acceptRows(rName, rRole),
			Footer:  "تماس صوتی و تصویری بله رایگان است؛ اگر کارت مخاطب ارسال نشد، از «جلسات من» دوباره وارد همین جلسه شوید.",
			Buttons: []domain.BotButton{{Label: "📅 جلسات من", Section: "sessions"}},
		})
		uc.enqueueBaleCallContact(ctx, proposerID, rName, rPhone, s, kindLabel, kindIcon)
	}

	uc.notifyInApp(ctx, userID, "جلسه در بله تأیید شد",
		fmt.Sprintf("پذیرش شما ثبت شد؛ کارت مخاطب %s برای %s در ربات بله ارسال شد.", proName, kindLabel))
	uc.notifyBaleCallCard(ctx, userID, &domain.BotCardData{
		Title:   "جلسه در بله تأیید شد",
		Icon:    "vc",
		Rows:    acceptRows(proName, proRole),
		Footer:  "تماس صوتی و تصویری بله رایگان است؛ کارت مخاطب در پیام بعدی می‌آید.",
		Buttons: []domain.BotButton{{Label: "📅 جلسات من", Section: "sessions"}},
	})
	uc.enqueueBaleCallContact(ctx, userID, proName, proPhone, s, kindLabel, kindIcon)
	return s, nil
}

// RespondBaleCallByChat is the bot-side accept/reject (inline buttons).
func (uc *BotUsecase) RespondBaleCallByChat(ctx context.Context, chatID string, sessionID uint, accept bool) (*domain.Session, error) {
	link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
	if err != nil || link == nil {
		return nil, domain.ErrForbidden
	}
	return uc.RespondBaleCall(ctx, link.UserID, sessionID, accept)
}

// WithdrawBaleCall lets the proposer take back their pending proposal.
func (uc *BotUsecase) WithdrawBaleCall(ctx context.Context, userID, sessionID uint) (*domain.Session, error) {
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil || s == nil {
		return nil, domain.ErrNotFound
	}
	if !uc.isSessionParty(ctx, s, userID) {
		return nil, domain.ErrForbidden
	}
	role := baleCallRoleOf(s, userID)
	if s.BaleCallStatus != domain.BaleCallPending || s.BaleCallProposedBy != role {
		return nil, domain.ErrConflict
	}
	proposer, err := uc.users.ByID(ctx, userID)
	if err != nil || proposer == nil || !proposer.Active {
		return nil, domain.ErrForbidden
	}
	kind := s.BaleCallKind
	baleCallReset(s, domain.BaleCallCanceled)
	if err := uc.sessions.Update(ctx, s); err != nil {
		return nil, err
	}

	otherID := uc.baleCallOtherID(ctx, s, userID)
	pName, _, _ := uc.baleCallPeer(proposer, s)
	if otherID != 0 && otherID != userID {
		uc.notifyInApp(ctx, otherID, "پیشنهاد جلسه در بله پس گرفته شد",
			fmt.Sprintf("%s پیشنهاد برگزاری جلسهٔ «%s» در بله را پس گرفت؛ جلسه طبق برنامهٔ قبلی برگزار می‌شود.", pName, s.Title))
		uc.notifyBaleCallCard(ctx, otherID, &domain.BotCardData{
			Title: "پیشنهاد جلسه در بله پس گرفته شد",
			Icon:  "vc",
			Rows: [][]string{
				{fmt.Sprintf("%s %s پیشنهاد %s را برای جلسهٔ «%s» پس گرفت.", "🚫", pName, baleCallKindLabel(kind), s.Title)},
				{fmt.Sprintf("%s جلسه طبق برنامهٔ قبلی در اتاق وُدّا برگزار می‌شود.", "📝")},
			},
			Footer:  "هر دو طرف می‌توانند دوباره پیشنهاد بدهند.",
			Buttons: []domain.BotButton{{Label: "📅 جلسات من", Section: "sessions"}},
		})
	}
	return s, nil
}

// WithdrawBaleCallByChat is the bot-side withdraw (inline button).
func (uc *BotUsecase) WithdrawBaleCallByChat(ctx context.Context, chatID string, sessionID uint) (*domain.Session, error) {
	link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
	if err != nil || link == nil {
		return nil, domain.ErrForbidden
	}
	return uc.WithdrawBaleCall(ctx, link.UserID, sessionID)
}

// ── ابزارهای ارسال ────────────────────────────────────────────────────────

// baleCallProposerIDFromField resolves the proposer user id from the stored
// role field of the session.
func (uc *BotUsecase) baleCallProposerIDFromField(ctx context.Context, s *domain.Session) uint {
	if s.BaleCallProposedBy == "learner" {
		return s.LearnerID
	}
	if teacherUser := uc.baleCallTeacherUser(ctx, s); teacherUser != nil {
		return teacherUser.ID
	}
	return 0
}

// notifyInApp stores one in-app notification (best-effort).
func (uc *BotUsecase) notifyInApp(ctx context.Context, userID uint, title, body string) {
	if userID == 0 || uc.notifs == nil {
		return
	}
	if err := uc.notifs.Create(ctx, &domain.Notification{UserID: userID, Title: title, Body: body}); err != nil {
		log.Printf("bale-call in-app notify: %v", err)
	}
}

// notifyBaleCallCard fans a rich card out to the user's active Bale chat.
func (uc *BotUsecase) notifyBaleCallCard(ctx context.Context, userID uint, d *domain.BotCardData) {
	if d == nil {
		return
	}
	uc.NotifyCard(ctx, userID, domain.BotKindBaleCall, d)
}

// enqueueBaleCallContact queues the contact-delivery event: the bot renders
// the card, then sends the other party's contact so the call is one tap away
// inside Bale.
func (uc *BotUsecase) enqueueBaleCallContact(ctx context.Context, userID uint, name, phone string, s *domain.Session, kindLabel, kindIcon string) {
	if userID == 0 || phone == "" {
		return
	}
	link, err := uc.links.ActiveByUser(ctx, userID, domain.BotProviderBale)
	if err != nil || link == nil {
		return
	}
	d := &domain.BotCardData{
		Title: fmt.Sprintf("مخاطب جلسه در بله ( %s )", kindLabel),
		Icon:  "vc",
		Rows: [][]string{
			{fmt.Sprintf("%s جلسه: %s ( #%s )", "📖", s.Title, toFaDigits(fmt.Sprintf("%d", s.ID)))},
			{fmt.Sprintf("%s نوع تماس: %s", kindIcon, kindLabel)},
			{fmt.Sprintf("%s کارت مخاطب «%s» بلافاصله در پیام بعدی ارسال می‌شود.", "📱", name)},
			{fmt.Sprintf("%s روی کارت بزنید تا چت او در بله باز شود؛ سپس از دکمهٔ تماس، تماس را شروع کنید.", kindIcon)},
			{fmt.Sprintf("%s کد جلسه برای هماهنگی: %s", "🆔", toFaDigits(fmt.Sprintf("%d", s.ID)))},
		},
		Footer:  "پیش از تماس، یک پیام کوتاه بفرستید تا طرف مقابل آماده باشد.",
		Buttons: []domain.BotButton{{Label: "🆘 پشتیبانی", Section: "support"}},
		Contact: &domain.BotCardContact{Name: name, Phone: phone},
	}
	uc.enqueueCard(ctx, link.ChatID, domain.BotKindBaleCallContact, fallbackTextOf(d), d.Marshal(), nil)
}

// userOrNil resolves a user, returning nil instead of an error.
func (uc *BotUsecase) userOrNil(ctx context.Context, userID uint) *domain.User {
	if userID == 0 || uc.users == nil {
		return nil
	}
	user, err := uc.users.ByID(ctx, userID)
	if err != nil || user == nil || !user.Active {
		return nil
	}
	return user
}
