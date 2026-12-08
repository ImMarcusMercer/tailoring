import Image from "next/image";

export default function BrandLogo() {
  return (
    <div className="brand-mark brand-image">
      <Image
        src="/branding/quids-logo-transparent-v1.webp"
        alt="Quijada Tailors shop logo"
        width={176}
        height={176}
        sizes="176px"
        priority
      />
    </div>
  );
}
