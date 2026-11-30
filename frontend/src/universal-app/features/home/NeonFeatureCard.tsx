/**
 * NeonFeatureCard — کارت ویژگی خانه با حاشیهٔ نئونی چرخان و تصویر پس‌زمینه (بازطراحی خانه).
 *
 * دو پالت: «learn» (سبز-طلایی نئونی) برای بنر «سه‌گام یادگیری» و «challenge»
 * (طلایی-مسی) برای بنر «چالش‌های قرآنی». متن روی لایهٔ تیرهٔ تصویر خوانا می‌ماند؛
 * حاشیهٔ متحرک با conic-gradient ماسک‌شده می‌چرخد و در prefers-reduced-motion
 * (بازنشانی سراسری) به‌صورت ایستا نمایش داده می‌شود — بدون تغییر تم اپ.
 */
import { Icon } from "../../ui/Icon";
import { resolveAssetUrl } from "../../platform/asset";

export type NeonFeaturePalette = "learn" | "challenge";

type NeonFeatureCardProps = {
  /** مسیر تصویر پس‌زمینه — همان اندازهٔ کادر اصلی با object-fit: cover. */
  image: string;
  palette: NeonFeaturePalette;
  /** نشان کوچک بالای عنوان (مثل «شروع کنید» / «رقابت قرآنی»). */
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  onClick: () => void;
  ariaLabel: string;
  /** عرض دسکتاپ — ارتفاع کارت کمی بلندتر می‌شود. */
  wide?: boolean;
};

export function NeonFeatureCard({
  image,
  palette,
  badge,
  title,
  subtitle,
  ctaLabel,
  onClick,
  ariaLabel,
  wide,
}: NeonFeatureCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`vodda-neon-feature vodda-neon-feature--${palette}`}
      aria-label={ariaLabel}
      style={{ height: wide ? 196 : 160 }}
    >
      <img
        src={resolveAssetUrl(image)}
        alt=""
        aria-hidden="true"
        className="vodda-neon-feature__image"
        loading="lazy"
      />
      {/* لایهٔ تیره برای خوانایی متن روی تصویر */}
      <span aria-hidden="true" className="vodda-neon-feature__shade" />
      {/* هالهٔ بیرونی محو + حلقهٔ نئونی چرخان */}
      <span aria-hidden="true" className="vodda-neon-feature__halo" />
      <span aria-hidden="true" className="vodda-neon-feature__ring" />
      <span className="vodda-neon-feature__body">
        <span className="vodda-neon-feature__badge">
          <Icon name="sparkle" size={12} />
          {badge}
        </span>
        <span className="vodda-neon-feature__title">{title}</span>
        <span className="vodda-neon-feature__subtitle">{subtitle}</span>
        <span className="vodda-neon-feature__cta">
          {ctaLabel}
          <Icon name="chevronL" size={14} stroke={2} />
        </span>
      </span>
    </button>
  );
}
