package usecase

import (
	"context"
	"log"
	"strings"
	"time"

	"vodda/backend/internal/config"
	"vodda/backend/internal/domain"
)

// Ceremony time and money bounds.
const (
	// CeremonyMinLead is how soon a ceremony can be scheduled from now.
	CeremonyMinLead = 2 * time.Hour
	// CeremonyDeadlineMax bounds how long a broadcast stays open.
	CeremonyDeadlineMax = 72 * time.Hour
	// CeremonyDeadlineBeforeEvent closes the race this long before the event.
	CeremonyDeadlineBeforeEvent = 6 * time.Hour
	// CeremonyDeadlineFloor keeps ultra-late calls actionable long enough
	// for reciters to actually see and answer the race.
	CeremonyDeadlineFloor = 2 * time.Hour
	// CeremonyMaxSearchingCalls limits an organizer's simultaneous open calls.
	CeremonyMaxSearchingCalls = 3
	// CeremonyBroadcastLimit caps one call's fan-out to reciters.
	CeremonyBroadcastLimit = 500
	// CeremonyDepositRate is the escrow share of the agreed price.
	CeremonyDepositRate = 50
	// CeremonyCancelFreeHours is the full-refund boundary.
	CeremonyCancelFreeHours = 48 * time.Hour
	// CeremonyCancelHalfHours is the half-refund boundary.
	CeremonyCancelHalfHours = 24 * time.Hour
	// CeremonyPriceMin/Max bound one reciter's agreed ceremony price (Toman).
	CeremonyPriceMin int64 = 10_000
	CeremonyPriceMax int64 = 100_000_000
)

// CeremonyUsecase implements خدمات حضوری قرآنی: ceremony calls, reciter
// acceptance, firm contracts with escrow deposits and settlement.
type CeremonyUsecase struct {
	ceremonies domain.CeremonyRepository
	teachers   domain.TeacherRepository
	users      domain.UserRepository
	financial  domain.FinancialRepository
	payments   *PaymentUsecase
	notifs     domain.NotificationRepository
	cfg        *config.Config
}

// NewCeremonyUsecase wires the ceremony dependencies.
func NewCeremonyUsecase(
	ceremonies domain.CeremonyRepository,
	teachers domain.TeacherRepository,
	users domain.UserRepository,
	financial domain.FinancialRepository,
	payments *PaymentUsecase,
	notifs domain.NotificationRepository,
	cfg *config.Config,
) *CeremonyUsecase {
	return &CeremonyUsecase{
		ceremonies: ceremonies,
		teachers:   teachers,
		users:      users,
		financial:  financial,
		payments:   payments,
		notifs:     notifs,
		cfg:        cfg,
	}
}

// CreateCeremonyCallInput is the organizer's broadcast request.
type CreateCeremonyCallInput struct {
	OfficialServiceID uint
	Note              string
	ScheduledAt       time.Time
	City              string
	VenueHint         string
	GuestsCount       int
	RecitersNeeded    int
	BudgetMin         int64
	BudgetMax         int64
	Audience          string
}

// CreateCall broadcasts a new ceremony call to eligible reciters.
func (uc *CeremonyUsecase) CreateCall(ctx context.Context, organizerID uint, in CreateCeremonyCallInput) (*domain.CeremonyCallView, error) {
	if err := uc.ExpireSweep(ctx); err != nil {
		log.Printf("ceremony: lazy expire: %v", err)
	}

	in.City = strings.TrimSpace(in.City)
	in.VenueHint = strings.TrimSpace(in.VenueHint)
	in.Audience = normalizeAudience(in.Audience)
	if in.OfficialServiceID == 0 || in.City == "" || len(in.City) > 80 || len(in.VenueHint) > 255 {
		return nil, domain.ErrValidation
	}
	if len(in.Note) > 300 {
		return nil, domain.ErrValidation
	}
	if in.ScheduledAt.Before(time.Now().Add(CeremonyMinLead)) {
		return nil, domain.ErrValidation
	}
	if in.BudgetMin < 0 || in.BudgetMax < 0 || (in.BudgetMax > 0 && in.BudgetMax < in.BudgetMin) {
		return nil, domain.ErrValidation
	}
	if in.GuestsCount < 0 || in.GuestsCount > 100_000 {
		return nil, domain.ErrValidation
	}

	svc, err := uc.teachers.OfficialServiceByID(ctx, in.OfficialServiceID)
	if err != nil || !svc.Active || svc.Mode != domain.OfficialServiceModeInPerson {
		return nil, domain.ErrValidation
	}
	recitersNeeded := in.RecitersNeeded
	if recitersNeeded <= 0 {
		recitersNeeded = 1
	}
	if recitersNeeded > 10 {
		return nil, domain.ErrValidation
	}
	if recitersNeeded > 1 && !svc.GroupCapable {
		recitersNeeded = 1
	}

	organizer, err := uc.users.ByID(ctx, organizerID)
	if err != nil {
		return nil, err
	}
	if !organizer.Active {
		return nil, domain.ErrForbidden
	}
	searching, err := uc.ceremonies.SearchingCallsForOrganizer(ctx, organizerID)
	if err != nil {
		return nil, err
	}
	if len(searching) >= CeremonyMaxSearchingCalls {
		return nil, domain.ErrConflict
	}

	deadline := in.ScheduledAt.Add(-CeremonyDeadlineBeforeEvent)
	if maxDeadline := time.Now().Add(CeremonyDeadlineMax); deadline.After(maxDeadline) {
		deadline = maxDeadline
	}
	if floor := time.Now().Add(CeremonyDeadlineFloor); deadline.Before(floor) {
		deadline = floor
	}

	call := &domain.CeremonyCall{
		OrganizerID:       organizerID,
		OfficialServiceID: svc.ID,
		Title:             svc.Title,
		Icon:              svc.Icon,
		Note:              strings.TrimSpace(in.Note),
		ScheduledAt:       in.ScheduledAt,
		City:              in.City,
		VenueHint:         in.VenueHint,
		GuestsCount:       in.GuestsCount,
		RecitersNeeded:    recitersNeeded,
		BudgetMin:         in.BudgetMin,
		BudgetMax:         in.BudgetMax,
		Audience:          in.Audience,
		Status:            domain.CeremonySearching,
		Deadline:          deadline,
		DepositRate:       CeremonyDepositRate,
	}
	if err := uc.ceremonies.CreateCall(ctx, call); err != nil {
		return nil, err
	}

	// Best-effort broadcast to every eligible reciter on the platform —
	// not just those with a registered presence service, otherwise a fresh
	// marketplace would never deliver its first ceremony call.
	broadcast := "🔔 فراخوان مراسم: " + svc.Title
	body := "یک مراسم «" + svc.Title + "» در " + in.City + " ثبت شد. اگر آمادگی دارید، با قیمت خود پذیرش دهید."
	for _, provider := range uc.broadcastAudience(ctx, in.Audience, organizerID) {
		uc.notify(ctx, provider.UserID, broadcast, body)
	}
	return uc.callView(ctx, call)
}

// broadcastAudience loads approved, available teachers the audience gender
// rule admits, excluding the organizer; used for ceremony call fan-out.
func (uc *CeremonyUsecase) broadcastAudience(ctx context.Context, audience string, excludeUserID uint) []*domain.Teacher {
	teachers, _, err := uc.teachers.List(ctx, domain.TeacherFilter{Status: domain.TeacherApproved, Limit: CeremonyBroadcastLimit})
	if err != nil {
		log.Printf("ceremony: broadcast audience lookup: %v", err)
		return nil
	}
	var out []*domain.Teacher
	for i := range teachers {
		teacher := &teachers[i]
		if !teacher.Available || teacher.UserID == excludeUserID {
			continue
		}
		if !audienceAdmits(audience, teacher.Female) {
			continue
		}
		out = append(out, teacher)
	}
	return out
}

func audienceAdmits(audience string, female bool) bool {
	switch audience {
	case domain.CeremonyAudienceBrothers:
		return !female
	case domain.CeremonyAudienceSisters:
		return female
	default:
		return true
	}
}

func normalizeAudience(a string) string {
	switch a {
	case domain.CeremonyAudienceBrothers, domain.CeremonyAudienceSisters:
		return a
	default:
		return domain.CeremonyAudienceBoth
	}
}

// OrganizerCalls lists the organizer's own ceremony calls (with offers).
func (uc *CeremonyUsecase) OrganizerCalls(ctx context.Context, organizerID uint, limit int) ([]domain.CeremonyCallView, error) {
	if err := uc.ExpireSweep(ctx); err != nil {
		log.Printf("ceremony: lazy expire: %v", err)
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	calls, err := uc.ceremonies.CallsForOrganizer(ctx, organizerID, limit)
	if err != nil {
		return nil, err
	}
	views := make([]domain.CeremonyCallView, 0, len(calls))
	for i := range calls {
		view, err := uc.callView(ctx, &calls[i])
		if err != nil {
			return nil, err
		}
		views = append(views, *view)
	}
	return views, nil
}

// CallViewForOrganizer returns one of the organizer's calls with offers.
func (uc *CeremonyUsecase) CallViewForOrganizer(ctx context.Context, organizerID, callID uint) (*domain.CeremonyCallView, error) {
	call, err := uc.ceremonies.CallByID(ctx, callID)
	if err != nil {
		return nil, err
	}
	if call.OrganizerID != organizerID {
		return nil, domain.ErrForbidden
	}
	return uc.callView(ctx, call)
}

func (uc *CeremonyUsecase) callView(ctx context.Context, call *domain.CeremonyCall) (*domain.CeremonyCallView, error) {
	offers, err := uc.ceremonies.OffersOfCall(ctx, call.ID)
	if err != nil {
		return nil, err
	}
	views := make([]domain.CeremonyOfferView, 0, len(offers))
	for i := range offers {
		views = append(views, *uc.offerView(&offers[i]))
	}
	uc.applyOrganizerDisplay(ctx, call)
	return &domain.CeremonyCallView{Call: call, Offers: views}, nil
}

// applyOrganizerDisplay fills the display-only organizer fields of calls.
// The raw organizer user row is never serialized (json:"-") — only its
// public name and avatar reach the client, so the reciters' inbox no longer
// leaks the organizer's mobile number and wallet balance.
func (uc *CeremonyUsecase) applyOrganizerDisplay(ctx context.Context, calls ...*domain.CeremonyCall) {
	for _, call := range calls {
		if call == nil || call.OrganizerID == 0 {
			continue
		}
		if call.Organizer != nil {
			call.OrganizerName = call.Organizer.Name
			call.OrganizerAvatarURL = call.Organizer.AvatarURL
			continue
		}
		if user, err := uc.users.ByID(ctx, call.OrganizerID); err == nil && user != nil {
			call.OrganizerName = user.Name
			call.OrganizerAvatarURL = user.AvatarURL
		}
	}
}

func (uc *CeremonyUsecase) offerView(offer *domain.CeremonyOffer) *domain.CeremonyOfferView {
	view := &domain.CeremonyOfferView{
		ID:          offer.ID,
		CallID:      offer.CallID,
		Status:      offer.Status,
		Price:       offer.Price,
		Message:     offer.Message,
		RespondedAt: offer.RespondedAt,
	}
	if offer.Teacher != nil {
		view.Provider = uc.providerView(offer.Teacher, false)
	}
	return view
}

// providerView projects a teacher for the reciter-facing surfaces. When
// withServices is true the active presence services are attached.
func (uc *CeremonyUsecase) providerView(teacher *domain.Teacher, withServices bool) *domain.CeremonyProviderView {
	view := &domain.CeremonyProviderView{
		TeacherID: teacher.ID,
		Tag:       teacher.Tag,
		Field:     teacher.Field,
		City:      teacher.City,
		Level:     teacher.Level,
		Tier:      teacher.Tier,
		Female:    teacher.Female,
		Rating:    teacher.Rating,
		Reviews:   teacher.Reviews,
		Sessions:  teacher.Sessions,
		Bio:       teacher.Bio,
		Samples:   []domain.CeremonySampleView{},
	}
	if teacher.User != nil {
		view.Name = teacher.User.Name
		view.AvatarURL = teacher.User.AvatarURL
	}
	for _, sample := range teacher.Samples {
		view.Samples = append(view.Samples, domain.CeremonySampleView{
			ID: sample.ID, Title: sample.Title, URL: sample.URL, Length: sample.Length,
		})
	}
	if withServices {
		if presence, err := uc.ceremonies.PresenceServicesOfTeacher(context.Background(), teacher.ID); err == nil {
			services := make([]domain.PresenceService, 0, len(presence))
			for i := range presence {
				if presence[i].Active {
					services = append(services, presence[i])
				}
			}
			view.Services = services
		}
	}
	return view
}

// ExpireSweep flips stale ceremony calls to expired. Runs lazily before
// reads and from the background ticker.
func (uc *CeremonyUsecase) ExpireSweep(ctx context.Context) error {
	_, err := uc.ceremonies.ExpireStaleCalls(ctx, time.Now())
	return err
}

// notify is a best-effort in-app notification helper.
func (uc *CeremonyUsecase) notify(ctx context.Context, userID uint, title, body string) {
	if uc.notifs == nil {
		return
	}
	if err := uc.notifs.Create(ctx, &domain.Notification{UserID: userID, Title: title, Body: body}); err != nil {
		log.Printf("ceremony: notification: %v", err)
	}
}
