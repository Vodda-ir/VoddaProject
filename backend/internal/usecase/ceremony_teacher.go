package usecase

import (
	"context"
	"log"
	"strings"
	"time"
	"vodda/backend/internal/domain"
)

// TeacherCeremonyInbox is the reciter's پذیرش payload: open calls their
// presence services qualify for, plus their placed offers.
func (uc *CeremonyUsecase) TeacherCeremonyInbox(ctx context.Context, userID uint) (*domain.CeremonyTeacherInbox, error) {
	if err := uc.ExpireSweep(ctx); err != nil {
		log.Printf("ceremony: lazy expire: %v", err)
	}
	teacher, err := uc.teachers.ByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}
	inbox := &domain.CeremonyTeacherInbox{
		Calls:  []domain.TeacherCeremonyCallView{},
		Offers: []domain.CeremonyOfferView{},
	}
	if teacher.Status != domain.TeacherApproved || !teacher.Available {
		return inbox, nil
	}
	services, err := uc.ceremonies.PresenceServicesOfTeacher(ctx, teacher.ID)
	if err != nil {
		return nil, err
	}
	matched := make(map[uint]bool, len(services))
	for i := range services {
		if services[i].Active {
			matched[services[i].OfficialServiceID] = true
		}
	}
	open, err := uc.ceremonies.OpenCalls(ctx, teacher.Female, teacher.UserID, 30)
	if err != nil {
		return nil, err
	}
	for i := range open {
		call := &open[i]
		// Venue stays confidential until a firm contract exists.
		call.VenueHint = ""
		view := domain.TeacherCeremonyCallView{
			Call:            call,
			MatchesServices: matched[call.OfficialServiceID],
		}
		if myOffer, err := uc.ceremonies.MyOfferOfCall(ctx, call.ID, teacher.ID); err == nil && myOffer != nil {
			view.Accepted = true
			offerView := uc.offerView(myOffer)
			view.MyOffer = offerView
		}
		// نام و آواتار عمومی برگزارکننده — بدون نشت موبایل/کیف پول.
		uc.applyOrganizerDisplay(ctx, call)
		inbox.Calls = append(inbox.Calls, view)
	}
	placed, err := uc.ceremonies.OffersOfTeacher(ctx, teacher.ID, 50)
	if err != nil {
		return nil, err
	}
	for i := range placed {
		inbox.Offers = append(inbox.Offers, *uc.offerView(&placed[i]))
	}
	return inbox, nil
}

// TeacherAccept answers a ceremony call with a price. The price defaults to
// the teacher's presence service for the requested topic.
func (uc *CeremonyUsecase) TeacherAccept(ctx context.Context, userID, callID uint, price *int64, message string) (*domain.CeremonyOfferView, error) {
	teacher, err := uc.teachers.ByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if teacher.Status != domain.TeacherApproved || !teacher.Verified || !teacher.Available {
		return nil, domain.ErrTeacherNotReady
	}
	call, err := uc.ceremonies.CallByID(ctx, callID)
	if err != nil {
		return nil, err
	}
	if call.OrganizerID == teacher.UserID {
		return nil, domain.ErrSelfBooking
	}
	if call.Status != domain.CeremonySearching || time.Now().After(call.Deadline) {
		return nil, domain.ErrConflict
	}
	if !audienceAdmits(call.Audience, teacher.Female) {
		return nil, domain.ErrForbidden
	}

	// Quality note: audio-bearing ceremonies prefer reciters with published
	// work samples, but samples cannot be uploaded anywhere in the product
	// yet — a hard gate here would deadlock every accept. The organizer
	// still reviews profile, rating and reviews before choosing.
	full, err := uc.teachers.ByID(ctx, teacher.ID)
	if err != nil {
		return nil, err
	}

	agreed := int64(0)
	if price != nil && *price > 0 {
		agreed = *price
	} else {
		services, err := uc.ceremonies.PresenceServicesOfTeacher(ctx, teacher.ID)
		if err != nil {
			return nil, err
		}
		for i := range services {
			if services[i].Active && services[i].OfficialServiceID == call.OfficialServiceID {
				agreed = services[i].BasePrice
				break
			}
		}
	}
	if agreed < CeremonyPriceMin || agreed > CeremonyPriceMax {
		return nil, domain.ErrValidation
	}
	if len(message) > 300 {
		return nil, domain.ErrValidation
	}

	if existing, err := uc.ceremonies.MyOfferOfCall(ctx, call.ID, teacher.ID); err == nil && existing != nil {
		if existing.Status == domain.CeremonyOfferWaiting || existing.Status == domain.CeremonyOfferChosen {
			return uc.offerView(existing), nil // idempotent re-accept
		}
		// پذیرش مجدد: پیشنهادِ آزادشده (انصراف قبلی) دوباره فعال می‌شود
		// تا بن‌بست «برگزارکننده منتظر است» برای همیشه باقی نماند و
		// قاری بتواند با قیمت تازه دوباره اعلام آمادگی کند.
		existing.Status = domain.CeremonyOfferWaiting
		if agreed > 0 {
			existing.Price = agreed
		}
		if msg := strings.TrimSpace(message); msg != "" {
			existing.Message = msg
		}
		existing.RespondedAt = time.Now()
		if err := uc.ceremonies.UpdateOffer(ctx, existing); err != nil {
			return nil, err
		}
		if n, err := uc.ceremonies.CountOffers(ctx, call.ID); err == nil && int(n) != call.OfferCount {
			call.OfferCount = int(n)
			if err := uc.ceremonies.UpdateCall(ctx, call); err != nil {
				log.Printf("ceremony: offer count update: %v", err)
			}
		}
		existing.Teacher = full
		if call.Organizer != nil {
			name := providerDisplayName(full)
			uc.notify(ctx, call.OrganizerID,
				"پذیرش جدید برای مراسم",
				name+" برای «"+call.Title+"» دوباره پذیرش داد. پروفایل و قیمت را ببینید و انتخاب کنید.")
		}
		return uc.offerView(existing), nil
	}

	offer := &domain.CeremonyOffer{
		CallID:      call.ID,
		TeacherID:   teacher.ID,
		Status:      domain.CeremonyOfferWaiting,
		Price:       agreed,
		Message:     strings.TrimSpace(message),
		RespondedAt: time.Now(),
	}
	if err := uc.ceremonies.CreateOffer(ctx, offer); err != nil {
		if existing, getErr := uc.ceremonies.MyOfferOfCall(ctx, call.ID, teacher.ID); getErr == nil && existing != nil {
			return uc.offerView(existing), nil
		}
		return nil, domain.ErrConflict
	}
	if n, err := uc.ceremonies.CountOffers(ctx, call.ID); err == nil {
		call.OfferCount = int(n)
		if err := uc.ceremonies.UpdateCall(ctx, call); err != nil {
			log.Printf("ceremony: offer count update: %v", err)
		}
	}
	offer.Teacher = full
	if call.Organizer != nil {
		name := providerDisplayName(full)
		uc.notify(ctx, call.OrganizerID,
			"پذیرش جدید برای مراسم",
			name+" برای «"+call.Title+"» پذیرش داد. پرفایل و قیمت را ببینید و انتخاب کنید.")
	}
	return uc.offerView(offer), nil
}

// TeacherWithdraw pulls a waiting offer back.
func (uc *CeremonyUsecase) TeacherWithdraw(ctx context.Context, userID, offerID uint) error {
	teacher, err := uc.teachers.ByUserID(ctx, userID)
	if err != nil {
		return err
	}
	offer, err := uc.ceremonies.OfferByID(ctx, offerID)
	if err != nil || offer.TeacherID != teacher.ID {
		return domain.ErrNotFound
	}
	if offer.Status != domain.CeremonyOfferWaiting {
		return domain.ErrConflict
	}
	offer.Status = domain.CeremonyOfferReleased
	if err := uc.ceremonies.UpdateOffer(ctx, offer); err != nil {
		return err
	}
	call := offer.Call
	if call != nil && call.OrganizerID > 0 {
		// شمارندهٔ پذیرش‌ها بعد از انصراف هم باید کم شود.
		if n, err := uc.ceremonies.CountOffers(ctx, call.ID); err == nil && int(n) != call.OfferCount {
			call.OfferCount = int(n)
			if err := uc.ceremonies.UpdateCall(ctx, call); err != nil {
				log.Printf("ceremony: offer count update: %v", err)
			}
		}
		uc.notify(ctx, call.OrganizerID,
			"انصراف قاری",
			providerDisplayName(teacher)+" از فراخوان «"+call.Title+"» انصراف داد؛ پذیرش‌های دیگران همچنان فعال است.")
	}
	return nil
}

// ── Presence services (قاری's in-person offerings) ──
