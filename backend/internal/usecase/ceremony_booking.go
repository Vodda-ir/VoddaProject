package usecase

import (
	"context"
	"fmt"
	"log"
	"strings"
	"time"
	"vodda/backend/internal/domain"
)

// ChooseOffer turns a waiting offer into a firm contract draft: the booking
// is created in deposit_pending and, when the call needs no more reciters,
// the race closes and the remaining candidates are released.
func (uc *CeremonyUsecase) ChooseOffer(ctx context.Context, organizerID, callID, offerID uint) (*domain.CeremonyBookingView, error) {
	call, err := uc.ceremonies.CallByID(ctx, callID)
	if err != nil {
		return nil, err
	}
	if call.OrganizerID != organizerID {
		return nil, domain.ErrForbidden
	}
	if call.Status != domain.CeremonySearching || time.Now().After(call.Deadline) {
		return nil, domain.ErrConflict
	}
	offer, err := uc.ceremonies.OfferByID(ctx, offerID)
	if err != nil || offer.CallID != call.ID {
		return nil, domain.ErrNotFound
	}
	if offer.Status != domain.CeremonyOfferWaiting {
		return nil, domain.ErrConflict
	}
	// ادعای اتمیک پیشنهاد — با دو تپ/دو تب همزمان فقط یک رزرو ساخته می‌شود.
	claimed, err := uc.ceremonies.ClaimOfferForChoose(ctx, offer.ID)
	if err != nil {
		return nil, err
	}
	if !claimed {
		return nil, domain.ErrConflict
	}
	teacher := offer.Teacher
	if teacher == nil {
		return nil, domain.ErrNotFound
	}

	booking := &domain.CeremonyBooking{
		CallID:            call.ID,
		OfferID:           offer.ID,
		ProviderID:        teacher.ID,
		ProviderUserID:    teacher.UserID,
		OrganizerID:       organizerID,
		OfficialServiceID: call.OfficialServiceID,
		ServiceTitle:      call.Title,
		ScheduledAt:       call.ScheduledAt,
		City:              call.City,
		Venue:             call.VenueHint,
		GuestsCount:       call.GuestsCount,
		Audience:          call.Audience,
		Price:             offer.Price,
		CommissionRate:    uc.cfg.PlatformCommissionPercent,
		CommissionAmount:  offer.Price * int64(uc.cfg.PlatformCommissionPercent) / 100,
		DepositRate:       call.DepositRate,
		DepositAmount:     offer.Price * int64(call.DepositRate) / 100,
		Note:              call.Note,
		Status:            domain.CeremonyBookingDepositPending,
	}
	if err := uc.ceremonies.CreateBooking(ctx, booking); err != nil {
		// ساخت قرارداد شکست خورد — ادعا را پس بگیر تا برگزارکننده
		// بتواند دوباره تلاش کند، نه اینکه در تعارض همیشگی بماند.
		offer.Status = domain.CeremonyOfferWaiting
		if revertErr := uc.ceremonies.UpdateOffer(ctx, offer); revertErr != nil {
			log.Printf("ceremony: unclaim offer=%d after failed booking: %v", offer.ID, revertErr)
		}
		return nil, err
	}

	chosen, err := uc.ceremonies.ChosenOfferCount(ctx, call.ID)
	if err == nil && int(chosen) >= call.RecitersNeeded {
		call.Status = domain.CeremonyAssigned
		if err := uc.ceremonies.UpdateCall(ctx, call); err != nil {
			log.Printf("ceremony: close call: %v", err)
		}
		others, err := uc.ceremonies.OffersOfCall(ctx, call.ID)
		if err == nil {
			for i := range others {
				other := &others[i]
				if other.ID == offer.ID || other.Status != domain.CeremonyOfferWaiting {
					continue
				}
				other.Status = domain.CeremonyOfferReleased
				if err := uc.ceremonies.UpdateOffer(ctx, other); err == nil && other.Teacher != nil {
					uc.notify(ctx, other.Teacher.UserID,
						"فراخوان مراسم بسته شد",
						"برگزارکننده این‌بار قاری دیگری را انتخاب کرد؛ فراخوان‌های بعدی را از دست ندهید.")
				}
			}
		}
	}

	if teacher.User != nil {
		uc.notify(ctx, teacher.UserID,
			"پذیرش شما انتخاب شد",
			"قرارداد مراسم «"+call.Title+"» ساخته شد. پس از پرداخت ودیعه توسط برگزارکننده، مراسم قطعی می‌شود.")
	}
	return uc.bookingView(ctx, booking, organizerID)
}

// CancelCall aborts a still-open ceremony call and releases all candidates.
func (uc *CeremonyUsecase) CancelCall(ctx context.Context, organizerID, callID uint) error {
	call, err := uc.ceremonies.CallByID(ctx, callID)
	if err != nil {
		return err
	}
	if call.OrganizerID != organizerID {
		return domain.ErrForbidden
	}
	if call.Status != domain.CeremonySearching {
		return domain.ErrConflict
	}
	call.Status = domain.CeremonyCanceled
	if err := uc.ceremonies.UpdateCall(ctx, call); err != nil {
		return err
	}
	offers, err := uc.ceremonies.OffersOfCall(ctx, call.ID)
	if err == nil {
		for i := range offers {
			offer := &offers[i]
			if offer.Status != domain.CeremonyOfferWaiting {
				continue
			}
			offer.Status = domain.CeremonyOfferReleased
			if err := uc.ceremonies.UpdateOffer(ctx, offer); err == nil && offer.Teacher != nil {
				uc.notify(ctx, offer.Teacher.UserID,
					"فراخوان مراسم لغو شد",
					"برگزارکننده فراخوان «"+call.Title+"» را لغو کرد.")
			}
		}
	}
	return nil
}

// DirectBookingInput books a reciter straight from their presence service.
type DirectBookingInput struct {
	PresenceServiceID uint
	ScheduledAt       time.Time
	City              string
	VenueHint         string
	Note              string
}

// DirectBooking creates a deposit_pending contract from a presence service,
// bypassing the call race.
func (uc *CeremonyUsecase) DirectBooking(ctx context.Context, userID uint, in DirectBookingInput) (*domain.CeremonyBookingView, error) {
	in.City = strings.TrimSpace(in.City)
	in.VenueHint = strings.TrimSpace(in.VenueHint)
	if in.PresenceServiceID == 0 || in.City == "" || len(in.City) > 80 || len(in.VenueHint) > 255 || len(in.Note) > 300 {
		return nil, domain.ErrValidation
	}
	if in.ScheduledAt.Before(time.Now().Add(CeremonyMinLead)) {
		return nil, domain.ErrValidation
	}
	user, err := uc.users.ByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if !user.Active {
		return nil, domain.ErrForbidden
	}
	service, err := uc.ceremonies.PresenceServiceByID(ctx, in.PresenceServiceID)
	if err != nil {
		return nil, err
	}
	if !service.Active || service.Teacher == nil {
		return nil, domain.ErrValidation
	}
	teacher := service.Teacher
	if teacher.Status != domain.TeacherApproved || !teacher.Available {
		return nil, domain.ErrTeacherNotReady
	}
	if teacher.UserID == userID {
		return nil, domain.ErrSelfBooking
	}

	booking := &domain.CeremonyBooking{
		ProviderID:        teacher.ID,
		ProviderUserID:    teacher.UserID,
		OrganizerID:       userID,
		OfficialServiceID: service.OfficialServiceID,
		ServiceTitle:      service.Title,
		ScheduledAt:       in.ScheduledAt,
		City:              in.City,
		Venue:             in.VenueHint,
		Audience:          domain.CeremonyAudienceBoth,
		Price:             service.BasePrice,
		CommissionRate:    uc.cfg.PlatformCommissionPercent,
		CommissionAmount:  service.BasePrice * int64(uc.cfg.PlatformCommissionPercent) / 100,
		DepositRate:       CeremonyDepositRate,
		DepositAmount:     service.BasePrice * CeremonyDepositRate / 100,
		Note:              strings.TrimSpace(in.Note),
		Status:            domain.CeremonyBookingDepositPending,
	}
	if err := uc.ceremonies.CreateBooking(ctx, booking); err != nil {
		return nil, err
	}
	uc.notify(ctx, teacher.UserID,
		"درخواست مراسم جدید",
		"یک برگزارکننده برای «"+service.Title+"» درخواست مستقیم ثبت کرد؛ منتظر پرداخت ودیعه است.")
	return uc.bookingView(ctx, booking, userID)
}

// MyBookings lists every ceremony contract the user participates in.
func (uc *CeremonyUsecase) MyBookings(ctx context.Context, userID uint, limit int) ([]domain.CeremonyBookingView, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	bookings, err := uc.ceremonies.BookingsForUser(ctx, userID, limit)
	if err != nil {
		return nil, err
	}
	views := make([]domain.CeremonyBookingView, 0, len(bookings))
	for i := range bookings {
		view, err := uc.bookingView(ctx, &bookings[i], userID)
		if err != nil {
			return nil, err
		}
		views = append(views, *view)
	}
	return views, nil
}

// BookingView returns one booking with role-aware privacy (venue and phones
// unlock once the deposit is in escrow).
func (uc *CeremonyUsecase) BookingView(ctx context.Context, userID, bookingID uint) (*domain.CeremonyBookingView, error) {
	booking, err := uc.ceremonies.BookingByID(ctx, bookingID)
	if err != nil {
		return nil, err
	}
	if booking.OrganizerID != userID && booking.ProviderUserID != userID {
		return nil, domain.ErrForbidden
	}
	return uc.bookingView(ctx, booking, userID)
}

func (uc *CeremonyUsecase) bookingView(ctx context.Context, booking *domain.CeremonyBooking, viewerID uint) (*domain.CeremonyBookingView, error) {
	role := "organizer"
	if viewerID != 0 && booking.ProviderUserID == viewerID && booking.OrganizerID != viewerID {
		role = "provider"
	}
	firm := booking.Status == domain.CeremonyBookingDepositPaid || booking.Status == domain.CeremonyBookingSettled

	view := &domain.CeremonyBookingView{
		ID:               booking.ID,
		CallID:           booking.CallID,
		Role:             role,
		Status:           booking.Status,
		ScheduledAt:      booking.ScheduledAt,
		City:             booking.City,
		Venue:            "",
		GuestsCount:      booking.GuestsCount,
		Audience:         booking.Audience,
		ServiceTitle:     booking.ServiceTitle,
		Price:            booking.Price,
		CommissionRate:   booking.CommissionRate,
		CommissionAmount: booking.CommissionAmount,
		DepositRate:      booking.DepositRate,
		DepositAmount:    booking.DepositAmount,
		Note:             booking.Note,
		CreatedAt:        booking.CreatedAt,
		SettledAt:        booking.SettledAt,
	}
	if firm {
		view.Venue = booking.Venue
	}
	if booking.Provider != nil {
		view.Provider = domain.CeremonyBookingProvider{
			TeacherID: booking.Provider.ID,
			Name:      providerDisplayName(booking.Provider),
			AvatarURL: providerAvatar(booking.Provider),
			Tag:       booking.Provider.Tag,
			City:      booking.Provider.City,
			Tier:      booking.Provider.Tier,
		}
		if firm && booking.Provider.User != nil {
			view.Provider.Phone = booking.Provider.User.Mobile
		}
	}
	if booking.Organizer != nil {
		view.Organizer = domain.CeremonyBookingParty{
			Name:      organizerDisplayName(booking.Organizer),
			AvatarURL: booking.Organizer.AvatarURL,
		}
		if firm {
			view.Organizer.Phone = booking.Organizer.Mobile
		}
	}
	return view, nil
}

func providerDisplayName(teacher *domain.Teacher) string {
	if teacher.User != nil && strings.TrimSpace(teacher.User.Name) != "" {
		return strings.TrimSpace(teacher.User.Name)
	}
	return "قاری وُدّا"
}

func providerAvatar(teacher *domain.Teacher) string {
	if teacher.User != nil {
		return teacher.User.AvatarURL
	}
	return ""
}

func organizerDisplayName(user *domain.User) string {
	name := strings.TrimSpace(user.Name)
	if name == "" {
		return "برگزارکننده"
	}
	// Privacy: only the first given name leaves the platform before contact
	// details unlock.
	if parts := strings.Fields(name); len(parts) > 0 {
		return parts[0]
	}
	return name
}

// CeremonyPayResult is the pay-deposit outcome: wallet payments settle
// immediately; gateway payments carry the OnlinePG token.
type CeremonyPayResult struct {
	Booking       *domain.CeremonyBookingView `json:"booking"`
	PaidViaWallet bool                        `json:"paid_via_wallet,omitempty"`
	Token         string                      `json:"token,omitempty"`
	ResNum        string                      `json:"res_num,omitempty"`
	Amount        int64                       `json:"amount,omitempty"`
}

// PayDeposit funds the escrow: wallet settles instantly, the gateway path
// returns a Sep token the payer's browser posts to OnlinePG.
func (uc *CeremonyUsecase) PayDeposit(ctx context.Context, userID, bookingID uint, method, returnPath string) (*CeremonyPayResult, error) {
	booking, err := uc.ceremonies.BookingByID(ctx, bookingID)
	if err != nil {
		return nil, err
	}
	if booking.OrganizerID != userID {
		return nil, domain.ErrForbidden
	}
	if booking.Status != domain.CeremonyBookingDepositPending {
		return nil, domain.ErrConflict
	}
	if method != "wallet" && method != "gateway" {
		return nil, domain.ErrValidation
	}

	if method == "wallet" {
		if _, err := uc.financial.PayCeremonyDepositFromWallet(ctx, booking.ID, userID, booking.DepositAmount); err != nil {
			return nil, err
		}
		updated, err := uc.ceremonies.BookingByID(ctx, booking.ID)
		if err != nil {
			return nil, err
		}
		uc.notify(ctx, booking.ProviderUserID,
			"مراسم قطعی شد",
			"ودیعه قرارداد «"+booking.ServiceTitle+"» پرداخت شد؛ جزئیات مکان و زمان در قرارداد فعال است.")
		view, err := uc.bookingView(ctx, updated, userID)
		if err != nil {
			return nil, err
		}
		return &CeremonyPayResult{Booking: view, PaidViaWallet: true}, nil
	}

	if uc.payments == nil {
		return nil, domain.ErrForbidden
	}
	if err := uc.payments.FailPendingCeremonyOrders(ctx, booking.ID); err != nil {
		log.Printf("ceremony: fail stale orders: %v", err)
	}
	user, err := uc.users.ByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	result, err := uc.payments.CreateCeremonyDepositPayment(ctx, user, booking, returnPath)
	if err != nil {
		return nil, err
	}
	view, err := uc.bookingView(ctx, booking, userID)
	if err != nil {
		return nil, err
	}
	return &CeremonyPayResult{Booking: view, Token: result.Token, ResNum: result.ResNum, Amount: result.Amount}, nil
}

// ConfirmBooking marks the executed ceremony settled and pays the reciter.
func (uc *CeremonyUsecase) ConfirmBooking(ctx context.Context, userID, bookingID uint) (*domain.CeremonyBookingView, error) {
	booking, err := uc.ceremonies.BookingByID(ctx, bookingID)
	if err != nil {
		return nil, err
	}
	if booking.OrganizerID != userID {
		return nil, domain.ErrForbidden
	}
	if booking.Status != domain.CeremonyBookingDepositPaid {
		return nil, domain.ErrConflict
	}
	if time.Now().Before(booking.ScheduledAt) {
		return nil, domain.ErrConflict
	}
	payout := booking.Price - booking.CommissionAmount
	if payout < 0 {
		return nil, domain.ErrInternal
	}
	if _, err := uc.financial.SettleCeremonyBooking(ctx, booking.ID, booking.ProviderUserID, payout, booking.CommissionAmount, booking.Price); err != nil {
		return nil, err
	}
	updated, err := uc.ceremonies.BookingByID(ctx, bookingID)
	if err != nil {
		return nil, err
	}
	uc.notify(ctx, booking.ProviderUserID,
		"تسویه مراسم انجام شد",
		fmt.Sprintf("قرارداد «%s» تسویه شد و مبلغ به کیف پول شما اضافه گردید.", booking.ServiceTitle))
	uc.notify(ctx, booking.OrganizerID,
		"مراسم تکمیل شد",
		"از همراهی شما سپاسگزاریم؛ اگر مایل باشید برای قاری نظر ثبت کنید.")
	view, err := uc.bookingView(ctx, updated, userID)
	if err != nil {
		return nil, err
	}
	return view, nil
}

// CancelBooking applies the escrow refund policy. Pending-deposit contracts
// cancel freely; funded contracts follow the time-based policy for the
// organizer and full protection for a reciter whose contract is dropped.
func (uc *CeremonyUsecase) CancelBooking(ctx context.Context, userID, bookingID uint) (*domain.CeremonyBookingView, error) {
	booking, err := uc.ceremonies.BookingByID(ctx, bookingID)
	if err != nil {
		return nil, err
	}
	isOrganizer := booking.OrganizerID == userID
	isProvider := booking.ProviderUserID == userID
	if !isOrganizer && !isProvider {
		return nil, domain.ErrForbidden
	}
	if booking.Status != domain.CeremonyBookingDepositPaid && booking.Status != domain.CeremonyBookingDepositPending {
		return nil, domain.ErrConflict
	}

	deposit := booking.DepositAmount
	if booking.Status == domain.CeremonyBookingDepositPending {
		deposit = 0
	}
	var organizerRefund, providerShare int64
	if deposit > 0 {
		if isProvider {
			organizerRefund, providerShare = deposit, 0
		} else {
			delta := time.Until(booking.ScheduledAt)
			switch {
			case delta >= CeremonyCancelFreeHours:
				organizerRefund, providerShare = deposit, 0
			case delta >= CeremonyCancelHalfHours:
				organizerRefund = deposit / 2
				providerShare = deposit - organizerRefund
			default:
				organizerRefund, providerShare = 0, deposit
			}
		}
	}
	if _, err := uc.financial.CancelCeremonyBooking(ctx, booking.ID, organizerRefund, providerShare); err != nil {
		return nil, err
	}
	updated, err := uc.ceremonies.BookingByID(ctx, booking.ID)
	if err != nil {
		return nil, err
	}
	if isOrganizer {
		uc.notify(ctx, booking.ProviderUserID, "قرارداد مراسم لغو شد",
			"قرارداد «"+booking.ServiceTitle+"» توسط برگزارکننده لغو شد؛ سهم شما طبق سیاست لغو اعمال گردید.")
	} else {
		uc.notify(ctx, booking.OrganizerID, "انصراف قاری",
			"قاری قرارداد «"+booking.ServiceTitle+"» را لغو کرد؛ ودیعه به‌طور کامل به کیف پول شما بازگشت.")
	}
	view, err := uc.bookingView(ctx, updated, userID)
	if err != nil {
		return nil, err
	}
	return view, nil
}

// ── Teacher (reciter) side ──
