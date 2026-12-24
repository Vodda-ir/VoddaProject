package usecase

import (
	"context"
	"sort"
	"strings"
	"vodda/backend/internal/domain"
)

// MyPresenceServices lists the teacher's in-person offerings.
func (uc *CeremonyUsecase) MyPresenceServices(ctx context.Context, userID uint) ([]domain.PresenceService, error) {
	teacher, err := uc.teachers.ByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}
	return uc.ceremonies.PresenceServicesOfTeacher(ctx, teacher.ID)
}

// PresenceServiceInput is the create/update payload. The title always comes
// from the official catalog entry — like online services, reciters never
// invent titles.
type PresenceServiceInput struct {
	OfficialServiceID uint
	BasePrice         int64
	Duration          int
	Cities            string
	Note              string
}

func (uc *CeremonyUsecase) validatePresenceInput(ctx context.Context, in PresenceServiceInput) (*domain.OfficialService, error) {
	svc, err := uc.teachers.OfficialServiceByID(ctx, in.OfficialServiceID)
	if err != nil || !svc.Active || svc.Mode != domain.OfficialServiceModeInPerson {
		return nil, domain.ErrValidation
	}
	if in.BasePrice < CeremonyPriceMin || in.BasePrice > CeremonyPriceMax {
		return nil, domain.ErrValidation
	}
	if in.Duration == 0 {
		in.Duration = 60
	}
	if in.Duration < 15 || in.Duration > 600 {
		return nil, domain.ErrValidation
	}
	if len(in.Cities) > 255 || len(in.Note) > 300 {
		return nil, domain.ErrValidation
	}
	return svc, nil
}

// AddPresenceService publishes a new in-person offering.
func (uc *CeremonyUsecase) AddPresenceService(ctx context.Context, userID uint, in PresenceServiceInput) (*domain.PresenceService, error) {
	teacher, err := uc.teachers.ByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if teacher.Status != domain.TeacherApproved {
		return nil, domain.ErrTeacherNotReady
	}
	svc, err := uc.validatePresenceInput(ctx, in)
	if err != nil {
		return nil, err
	}
	if count, err := uc.ceremonies.CountPresenceServicesOfTeacher(ctx, teacher.ID); err == nil && count >= domain.PresenceServiceMaxPerTeacher {
		return nil, domain.ErrConflict
	}
	service := &domain.PresenceService{
		TeacherID:         teacher.ID,
		OfficialServiceID: svc.ID,
		Title:             svc.Title,
		BasePrice:         in.BasePrice,
		Duration:          in.Duration,
		Cities:            strings.TrimSpace(in.Cities),
		Note:              strings.TrimSpace(in.Note),
		Active:            true,
	}
	if err := uc.ceremonies.CreatePresenceService(ctx, service); err != nil {
		return nil, err
	}
	return service, nil
}

// UpdatePresenceService edits the teacher's own offering.
func (uc *CeremonyUsecase) UpdatePresenceService(ctx context.Context, userID, serviceID uint, in PresenceServiceInput) (*domain.PresenceService, error) {
	teacher, err := uc.teachers.ByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}
	service, err := uc.ceremonies.PresenceServiceByID(ctx, serviceID)
	if err != nil {
		return nil, err
	}
	if service.TeacherID != teacher.ID {
		return nil, domain.ErrForbidden
	}
	svc, err := uc.validatePresenceInput(ctx, in)
	if err != nil {
		return nil, err
	}
	service.OfficialServiceID = svc.ID
	service.Title = svc.Title
	service.BasePrice = in.BasePrice
	service.Duration = in.Duration
	service.Cities = strings.TrimSpace(in.Cities)
	service.Note = strings.TrimSpace(in.Note)
	if err := uc.ceremonies.UpdatePresenceService(ctx, service); err != nil {
		return nil, err
	}
	return service, nil
}

// DeletePresenceService removes the teacher's own offering.
func (uc *CeremonyUsecase) DeletePresenceService(ctx context.Context, userID, serviceID uint) error {
	teacher, err := uc.teachers.ByUserID(ctx, userID)
	if err != nil {
		return err
	}
	return uc.ceremonies.DeletePresenceService(ctx, teacher.ID, serviceID)
}

// ── Public presence catalog ──

// PresenceProviders lists approved reciters that publish at least one active
// presence service, optionally filtered by city and catalog entry.
func (uc *CeremonyUsecase) PresenceProviders(ctx context.Context, city string, officialServiceID uint, limit int) ([]domain.CeremonyProviderView, error) {
	if limit <= 0 || limit > 60 {
		limit = 60
	}
	ids, err := uc.ceremonies.PresenceServiceTeacherIDs(ctx, 120)
	if err != nil {
		return nil, err
	}
	city = strings.TrimSpace(city)
	views := make([]domain.CeremonyProviderView, 0, len(ids))
	for _, id := range ids {
		teacher, err := uc.teachers.ByID(ctx, id)
		if err != nil || teacher == nil || teacher.Status != domain.TeacherApproved {
			continue
		}
		services, err := uc.ceremonies.PresenceServicesOfTeacher(ctx, teacher.ID)
		if err != nil {
			continue
		}
		active := make([]domain.PresenceService, 0, len(services))
		for i := range services {
			if !services[i].Active {
				continue
			}
			if officialServiceID != 0 && services[i].OfficialServiceID != officialServiceID {
				continue
			}
			active = append(active, services[i])
		}
		if len(active) == 0 {
			continue
		}
		if city != "" && teacher.City != city && !citiesContain(active, city) {
			continue
		}
		view := uc.providerView(teacher, false)
		view.Services = active
		views = append(views, *view)
		if len(views) >= limit {
			break
		}
	}
	sort.SliceStable(views, func(i, j int) bool {
		if views[i].Rating != views[j].Rating {
			return views[i].Rating > views[j].Rating
		}
		return views[i].Sessions > views[j].Sessions
	})
	return views, nil
}

func citiesContain(services []domain.PresenceService, city string) bool {
	for i := range services {
		for _, part := range strings.Split(services[i].Cities, ",") {
			if strings.TrimSpace(part) == city {
				return true
			}
		}
	}
	return false
}

// PresenceProvider returns one reciter's public presence profile.
func (uc *CeremonyUsecase) PresenceProvider(ctx context.Context, teacherID uint) (*domain.CeremonyProviderView, error) {
	teacher, err := uc.teachers.ByID(ctx, teacherID)
	if err != nil {
		return nil, err
	}
	if teacher.Status != domain.TeacherApproved {
		return nil, domain.ErrNotFound
	}
	services, err := uc.ceremonies.PresenceServicesOfTeacher(ctx, teacher.ID)
	if err != nil {
		return nil, err
	}
	active := make([]domain.PresenceService, 0, len(services))
	for i := range services {
		if services[i].Active {
			active = append(active, services[i])
		}
	}
	if len(active) == 0 {
		return nil, domain.ErrNotFound
	}
	view := uc.providerView(teacher, false)
	view.Services = active
	return view, nil
}
