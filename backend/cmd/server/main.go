// Command server is the entrypoint for the Vodda backend API.
package main

import (
        "context"
        "errors"
        "log"
        "net/http"
        "os"
        "os/signal"
        "syscall"
        "time"

        "vodda/backend/internal/config"
        delivery "vodda/backend/internal/delivery/http"
        "vodda/backend/internal/platform/database"
        "vodda/backend/internal/platform/payment"
        "vodda/backend/internal/platform/sms"
        "vodda/backend/internal/platform/token"
        "vodda/backend/internal/repository"
        "vodda/backend/internal/seed"
        "vodda/backend/internal/usecase"
)

func main() {
        cfg := config.Load()
        if err := cfg.Validate(); err != nil {
                log.Fatalf("configuration: %v", err)
        }

        db, err := database.Connect(cfg)
        if err != nil {
                log.Fatalf("database: %v", err)
        }
        sqlDB, err := db.DB()
        if err != nil {
                log.Fatalf("database handle: %v", err)
        }
        defer func() {
                if err := sqlDB.Close(); err != nil {
                        log.Printf("database close: %v", err)
                }
        }()

        if err := database.Migrate(db); err != nil {
                log.Fatalf("migrate: %v", err)
        }
        if cfg.AutoSeed {
                if err := seed.Run(db); err != nil {
                        log.Printf("seed development data: %v", err)
                }
        }
        if err := seed.RunRequired(db); err != nil {
                log.Fatalf("required seed: %v", err)
        }
        // بند ۴ — بانک سؤال تعیین‌سطح باید در هر محیطی موجود باشد (idempotent).
        if err := seed.RunPlacement(db); err != nil {
                log.Fatalf("placement seed: %v", err)
        }
        // بند ۹ — کتابخانهٔ منابع آموزشی باید در هر محیطی موجود باشد (idempotent).
        if err := seed.RunResources(db); err != nil {
                log.Fatalf("resources seed: %v", err)
        }

        userRepo := repository.NewUserRepository(db)
        teacherRepo := repository.NewTeacherRepository(db)
        sessionRepo := repository.NewSessionRepository(db)
        reviewRepo := repository.NewReviewRepository(db)
        walletRepo := repository.NewWalletRepository(db)
        financialRepo := repository.NewFinancialRepository(db)
        onboardingRepo := repository.NewTeacherOnboardingRepository(db)
        reviewTransactionRepo := repository.NewReviewTransactionRepository(db)
        otpRepo := repository.NewOTPRepository(db)
        notifRepo := repository.NewNotificationRepository(db)
        // لایهٔ اطلاع‌رسانی ربات: هر اعلان درون‌اپ به‌صورت کارت به صف بله هم می‌رود
        // (فاز گزارش‌محور). خطاها هرگز جریان اصلی نمی‌شکنند.
        botRepo := repository.NewBotRepository(db)
        botNotifRepo := repository.NewBotFanoutNotifications(notifRepo, botRepo)
        supportRepo := repository.NewSupportMessageRepository(db)
        supportChatRepo := repository.NewSupportChatRepository(db)
        auditRepo := repository.NewAdminAuditRepository(db)
        analyticsRepo := repository.NewAnalyticsRepository(db)
        settingsRepo := repository.NewSettingRepository(db)
        postRepo := repository.NewPostRepository(db)

        tm := token.NewManager(cfg.JWTSecret, cfg.TokenExpiration)
        sender := sms.New(cfg.SMS)
        // ربات پیام‌رسان (بله) — پیوند حساب، صف خروجی، OTP و یادآور جلسات.
        // اگر BOT_API_SECRET ست نشده باشد مسیرهای /bot غیرفعال می‌مانند.
        botUsecase := usecase.NewBotUsecase(
                botRepo, userRepo, teacherRepo, sessionRepo, notifRepo, tm, cfg,
        )
        supportUsecase := usecase.NewSupportUsecase(supportRepo).WithObservers(botNotifRepo, userRepo)
        supportChatUsecase := usecase.NewSupportChatUsecase(supportChatRepo).WithObservers(botNotifRepo, userRepo)

        paymentRepo := repository.NewPaymentRepository(db)
        samanClient := payment.NewSaman(cfg.Saman.TerminalID, cfg.Saman.SiteURL, cfg.Saman.BaseURL)

        ceremonyRepo := repository.NewCeremonyRepository(db)
        paymentUsecase := usecase.NewPaymentUsecase(
                paymentRepo, financialRepo, userRepo, teacherRepo, botNotifRepo, sessionRepo,
                ceremonyRepo, samanClient, cfg,
        ).WithBot(botUsecase)

        sessionUsecase := usecase.NewSessionUsecase(sessionRepo, teacherRepo, userRepo, walletRepo, botNotifRepo, cfg, financialRepo).WithBookingGateway(paymentUsecase).WithBot(botUsecase)
        bbbUsecase := usecase.NewBbbUsecase(sessionUsecase, userRepo, settingsRepo, cfg)
        dispatchUsecase := usecase.NewDispatchUsecase(
                repository.NewDispatchRepository(db), teacherRepo, userRepo, sessionUsecase, botNotifRepo,
        )
        ceremonyUsecase := usecase.NewCeremonyUsecase(
                ceremonyRepo, teacherRepo, userRepo, financialRepo, paymentUsecase, botNotifRepo, cfg,
        )

        // چالش‌های قرآنی + امتیاز اینستاقرآن — مدیریت فقط با ادمین.
        challengeRepo := repository.NewChallengeRepository(db)
        pointRepo := repository.NewPointRepository(db)
        challengeUsecase := usecase.NewChallengeUsecase(challengeRepo, pointRepo, userRepo, botNotifRepo)

        // اختلاف جلسات (بند ۱۰) — ثبت طرفین، رسیدگی صریح ادمین.
        disputeRepo := repository.NewDisputeRepository(db)
        disputeUsecase := usecase.NewDisputeUsecase(
                disputeRepo, sessionRepo, teacherRepo, userRepo, financialRepo, botNotifRepo,
                &usecase.NoShowConfig{CompensationPercent: cfg.NoShowCompensationPercent},
        ).WithBot(botUsecase)

        // بند ۴ — آزمون تعیین‌سطح و پروفایل یادگیری + بند ۳ — ساختار دوره.
        learningRepo := repository.NewLearningRepository(db)
        courseRepo := repository.NewCourseRepository(db)
        learningUsecase := usecase.NewLearningUsecase(learningRepo, sessionRepo)
        courseUsecase := usecase.NewCourseUsecase(courseRepo, teacherRepo, userRepo).WithNotifier(botNotifRepo)

        // بند ۹ — کتابخانهٔ منابع آموزشی.
        resourceRepo := repository.NewResourceRepository(db)
        resourceUsecase := usecase.NewResourceUsecase(resourceRepo)

        adminUsecase := usecase.NewAdminUsecase(userRepo, teacherRepo, sessionRepo, walletRepo, botNotifRepo, analyticsRepo,
                usecase.AdminExtendedDeps{
                        ReviewRepo:  reviewRepo,
                        ReviewTx:    reviewTransactionRepo,
                        Financial:   financialRepo,
                        Support:     supportRepo,
                        SupportChat: supportChatRepo,
                        Settings:    settingsRepo,
                        Disputes:    disputeRepo,
                })
        botUsecase.WithAdmin(adminUsecase)

        h := &delivery.Handler{
                Auth:         usecase.NewAuthUsecase(userRepo, otpRepo, sender, tm, cfg).WithObservers(botNotifRepo, settingsRepo).WithBotNotifier(botUsecase),
                User:         usecase.NewUserUsecase(userRepo, teacherRepo, onboardingRepo).WithNotifier(botNotifRepo),
                LearnerStats: usecase.NewLearnerAnalyticsUsecase(analyticsRepo),
                Teacher:      usecase.NewTeacherUsecase(teacherRepo, reviewRepo, userRepo).WithNotifier(botNotifRepo).WithSessions(sessionRepo),
                Session:      sessionUsecase,
                Learning:     learningUsecase,
                Course:       courseUsecase,
                Resources:    resourceUsecase,
                Bot:          botUsecase,

                Dispatch: dispatchUsecase,
                Ceremony: ceremonyUsecase,
                Wallet: usecase.NewWalletUsecaseWithFinancial(
                        walletRepo, userRepo, teacherRepo, botNotifRepo, financialRepo,
                        cfg.DevWalletChargeEnabled && !cfg.IsProduction(),
                ).WithSettlementConfig(cfg.PlatformCommissionPercent, cfg.WithdrawalReviewHours, cfg.SettlementMaxDays),
                Review:       usecase.NewReviewUsecase(reviewRepo, sessionRepo, teacherRepo, reviewTransactionRepo),
                Admin:        adminUsecase,
                Notif:        notifRepo,
                BotUsername:  cfg.BaleBotUsername,
                Live:         delivery.NewLiveHub(),
                BBB:          bbbUsecase,
                Challenge:    challengeUsecase,
                Dispute:      disputeUsecase,
                Blog:         usecase.NewBlogUsecase(postRepo),
                Payment:      paymentUsecase,
                FrontendBase: cfg.FrontendBaseURL,
        }

        readiness := func(ctx context.Context) error { return sqlDB.PingContext(ctx) }
        router := delivery.NewRouter(cfg, h, tm, readiness, delivery.RouterOperations{
                Users:       userRepo,
                Support:     supportUsecase,
                SupportChat: supportChatUsecase,
                Audit:       auditRepo,
        })

        srv := &http.Server{
                Addr:              cfg.ServerHost + ":" + cfg.ServerPort,
                Handler:           router,
                ReadHeaderTimeout: 10 * time.Second,
                ReadTimeout:       15 * time.Second,
                WriteTimeout:      30 * time.Second,
                IdleTimeout:       60 * time.Second,
        }

        go func() {
                log.Printf("vodda-backend listening on %s (env=%s)", srv.Addr, cfg.AppEnv)
                if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
                        log.Fatalf("listen: %v", err)
                }
        }()

        quit := make(chan os.Signal, 1)
        signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)

        go func() {
                ticker := time.NewTicker(time.Minute)
                defer ticker.Stop()
                for {
                        select {
                        case <-ticker.C:
                                if err := dispatchUsecase.ExpireSweep(context.Background()); err != nil {
                                        log.Printf("dispatch sweep: %v", err)
                                }
                                if err := ceremonyUsecase.ExpireSweep(context.Background()); err != nil {
                                        log.Printf("ceremony sweep: %v", err)
                                }
                                if err := sessionUsecase.ExpireSweep(context.Background()); err != nil {
                                        log.Printf("session sweep: %v", err)
                                }
                                if err := botUsecase.RemindersSweep(context.Background()); err != nil {
                                        log.Printf("bot reminder sweep: %v", err)
                                }
                        case <-quit:
                                return
                        }
                }
        }()

        <-quit
        log.Println("shutting down")
        ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
        defer cancel()
        if err := srv.Shutdown(ctx); err != nil {
                log.Printf("server shutdown: %v", err)
        }
}
