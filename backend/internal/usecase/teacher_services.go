package usecase

import (
	"context"
	"strconv"
	"strings"
	"vodda/backend/internal/domain"
)

// ListOfficialServices returns the platform-approved service catalog that
// teachers must pick from when publishing a bookable service.
func (uc *TeacherUsecase) ListOfficialServices(ctx context.Context) ([]domain.OfficialService, error) {
	return uc.teachers.OfficialServices(ctx)
}

// ListFreeServices powers the public «خدمات رایگان» board on the homepage.
func (uc *TeacherUsecase) ListFreeServices(ctx context.Context, limit int) ([]domain.FreeServiceCard, error) {
	return uc.teachers.FreePublicServices(ctx, limit)
}

// ── services ──

// AddService creates a bookable service for the teacher. New services remain
// service (OfficialServiceID). The official title/icon are copied from the
// catalog entry, so teachers cannot publish custom service titles. Because
// the catalog itself is platform-approved, the service becomes bookable
// immediately; admins may still deactivate any service.
func (uc *TeacherUsecase) AddService(ctx context.Context, userID uint, s *domain.Service) (*domain.Service, error) {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	if t.Status == domain.TeacherRejected {
		return nil, domain.ErrForbidden
	}
	if s.OfficialServiceID == nil {
		return nil, domain.ErrValidation
	}
	official, err := uc.teachers.OfficialServiceByID(ctx, *s.OfficialServiceID)
	if err != nil {
		return nil, domain.ErrValidation
	}
	s.ID = 0
	s.TeacherID = t.ID
	s.Title = official.Title
	s.Icon = official.Icon
	s.Active = true
	if err := validateService(s); err != nil {
		return nil, err
	}
	if err := uc.teachers.AddService(ctx, s); err != nil {
		return nil, err
	}
	NotifyAdmins(ctx, uc.notifs, uc.users, "مدیریت: خدمت جدید ثبت شد",
		"استاد خدمت «"+s.Title+"» را ثبت کرد.")
	return s, nil
}

// UpdateService edits a service owned by the teacher. Content changes return it
// to pending moderation. Teachers may deactivate but cannot self-approve.
func (uc *TeacherUsecase) UpdateService(ctx context.Context, userID uint, s *domain.Service) error {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return err
	}
	existing, err := uc.teachers.ServiceByID(ctx, s.ID)
	if err != nil {
		return err
	}
	if existing.TeacherID != t.ID {
		return domain.ErrForbidden
	}

	// Switching the official service is allowed; the title/icon always come
	// from the catalog, so teacher input can never alter the service title.
	if s.OfficialServiceID != nil && *s.OfficialServiceID != 0 {
		official, err := uc.teachers.OfficialServiceByID(ctx, *s.OfficialServiceID)
		if err != nil {
			return domain.ErrValidation
		}
		existing.OfficialServiceID = s.OfficialServiceID
		existing.Title = official.Title
		existing.Icon = official.Icon
	}
	if s.Duration > 0 {
		existing.Duration = s.Duration
	}
	// Price 0 is meaningful — it marks the service as free (خدمات رایگان).
	if s.Price >= 0 {
		existing.Price = s.Price
	}
	// Official content is pre-approved: catalog-based services stay active.
	existing.Active = s.Active
	if err := validateService(existing); err != nil {
		return err
	}
	return uc.teachers.UpdateService(ctx, existing)
}

// ToggleServiceActive is retained for compatibility but activation is an admin-only action.
func (uc *TeacherUsecase) ToggleServiceActive(ctx context.Context, userID uint, serviceID uint, active bool) error {
	if active {
		return domain.ErrForbidden
	}
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return err
	}
	s, err := uc.teachers.ServiceByID(ctx, serviceID)
	if err != nil {
		return err
	}
	if s.TeacherID != t.ID {
		return domain.ErrForbidden
	}
	s.Active = false
	return uc.teachers.UpdateService(ctx, s)
}

// DeleteService removes a service owned by the teacher.
func (uc *TeacherUsecase) DeleteService(ctx context.Context, userID, serviceID uint) error {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return err
	}
	s, err := uc.teachers.ServiceByID(ctx, serviceID)
	if err != nil {
		return err
	}
	if s.TeacherID != t.ID {
		return domain.ErrForbidden
	}
	return uc.teachers.DeleteService(ctx, t.ID, serviceID)
}

// ── session services (voice / text / video / in_person) ──

// OnlineServiceConfig is the merged view of one bookable session offering
// managed from «خدمات جلسات آنلاین» (voice/text/video) and «خدمات جلسات
// حضوری» (in_person). service_id is 0 until the teacher saves the config the
// first time; saving creates the underlying bookable service row (regular
// price/duration flow, wallet & gateway settlement included) so bookings
// keep working through the existing path. For in_person, Address carries the
// teacher's public meeting address (دفتر/مؤسسه) used by «در محل استاد».
type OnlineServiceConfig struct {
	Mode      string `json:"mode"`
	Title     string `json:"title"`
	Icon      string `json:"icon"`
	Duration  int    `json:"duration"`
	Price     int64  `json:"price"`
	Active    bool   `json:"active"`
	ServiceID uint   `json:"service_id"`
	Address   string `json:"address,omitempty"`
}

// onlineServiceCatalog is the platform-owned catalog of the session styles.
// Titles are server-side constants — the teacher only sets duration, price
// and the active switch (plus the meeting address for in_person).
var onlineServiceCatalog = []OnlineServiceConfig{
	{Mode: "voice", Title: "جلسهٔ تلفنی و صوتی", Icon: "phone", Duration: 30, Price: 150_000, Active: false},
	{Mode: "text", Title: "جلسهٔ متنی (چت)", Icon: "message", Duration: 60, Price: 100_000, Active: false},
	{Mode: "video", Title: "جلسهٔ تصویری", Icon: "video", Duration: 45, Price: 200_000, Active: false},
	{Mode: "in_person", Title: "جلسهٔ حضوری", Icon: "pin", Duration: 60, Price: 300_000, Active: false},
}

func onlineServiceDefault(mode domain.SessionMode) (OnlineServiceConfig, bool) {
	for _, entry := range onlineServiceCatalog {
		if domain.SessionMode(entry.Mode) == mode {
			return entry, true
		}
	}
	return OnlineServiceConfig{}, false
}

// OnlineServices returns the session configs of the teacher (online styles +
// in_person), merged with any saved rows.
func (uc *TeacherUsecase) OnlineServices(ctx context.Context, userID uint) ([]OnlineServiceConfig, error) {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	saved := make(map[domain.SessionMode]domain.Service, len(onlineServiceCatalog))
	for _, s := range t.Services {
		if s.Mode != "" {
			saved[s.Mode] = s
		}
	}
	out := make([]OnlineServiceConfig, 0, len(onlineServiceCatalog))
	for _, entry := range onlineServiceCatalog {
		if row, ok := saved[domain.SessionMode(entry.Mode)]; ok {
			entry.Duration = row.Duration
			entry.Price = row.Price
			entry.Active = row.Active
			entry.ServiceID = row.ID
		}
		// نشانی محل برگزاری حضوری — ملک پروفایل استاد، فقط برای ردیف حضوری
		if domain.SessionMode(entry.Mode) == domain.ModeInPerson {
			entry.Address = t.InPersonAddress
		}
		out = append(out, entry)
	}
	return out, nil
}

// UpsertOnlineService creates or updates the service row behind one of the
// session modes (voice/text/video/in_person). Teachers self-serve these
// configs: the titles come from the server catalog, so no moderation
// round-trip is needed. For in_person, address (optional) updates the
// teacher's public meeting address used by «در محل استاد» bookings.
func (uc *TeacherUsecase) UpsertOnlineService(ctx context.Context, userID uint, mode domain.SessionMode, duration int, price int64, active bool, address string) ([]OnlineServiceConfig, error) {
	defaults, ok := onlineServiceDefault(mode)
	if !ok || duration < 10 || duration > 240 || price < 0 || price > 1_000_000_000 {
		return nil, domain.ErrValidation
	}
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	if mode == domain.ModeInPerson {
		clean := strings.TrimSpace(address)
		if len([]rune(clean)) > 255 {
			return nil, domain.ErrValidation
		}
		t.InPersonAddress = clean
		if err := uc.teachers.Update(ctx, t); err != nil {
			return nil, err
		}
	}
	var existing *domain.Service
	for i := range t.Services {
		if t.Services[i].Mode == mode {
			existing = &t.Services[i]
			break
		}
	}
	if existing == nil {
		row := &domain.Service{
			TeacherID: t.ID,
			Title:     defaults.Title,
			Duration:  duration,
			Price:     price,
			Icon:      defaults.Icon,
			Active:    active,
			Mode:      mode,
		}
		if err := uc.teachers.AddService(ctx, row); err != nil {
			return nil, err
		}
		NotifyAdmins(ctx, uc.notifs, uc.users, "مدیریت: خدمت جلسهٔ آنلاین ثبت شد",
			"استاد خدمت آنلاین «"+defaults.Title+"» را با قیمت "+fmtInt(price)+" تومان فعال کرد.")
	} else {
		existing.Duration = duration
		existing.Price = price
		existing.Active = active
		if err := uc.teachers.UpdateService(ctx, existing); err != nil {
			return nil, err
		}
	}
	return uc.OnlineServices(ctx, userID)
}

// fmtInt renders an int64 with thousand separators for notification bodies.
func fmtInt(value int64) string {
	digits := strconv.FormatInt(value, 10)
	if len(digits) <= 3 {
		return digits
	}
	out := make([]byte, 0, len(digits)+len(digits)/3)
	for i := 0; i < len(digits); i++ {
		if i > 0 && (len(digits)-i)%3 == 0 {
			out = append(out, ',')
		}
		out = append(out, digits[i])
	}
	return string(out)
}

// ── work times ──

func validateService(s *domain.Service) error {
	if s == nil {
		return domain.ErrValidation
	}
	s.Title = strings.TrimSpace(s.Title)
	s.Icon = strings.TrimSpace(s.Icon)
	// Price 0 is allowed and marks a free service (جلسات رایگان اساتید);
	// negative prices stay invalid.
	if s.Title == "" || len([]rune(s.Title)) > 160 || s.Duration < 10 || s.Duration > 240 ||
		s.Price < 0 || s.Price > 1_000_000_000 || len([]rune(s.Icon)) > 30 {
		return domain.ErrValidation
	}
	return nil
}
