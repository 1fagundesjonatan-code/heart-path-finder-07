import { Eyebrow } from "@/features/landing/components/section-header";
import { useAssetAvailable } from "../../hooks/use-asset-available";
import { CREATOR_PHOTO_SRC, creator, testimonials } from "../../content";
import { Testimonials } from "./testimonials";

function CreatorPhoto() {
  const hasPhoto = useAssetAvailable(CREATOR_PHOTO_SRC);

  if (!hasPhoto) {
    return (
      <span
        aria-hidden="true"
        className="flex size-20 shrink-0 items-center justify-center rounded-full border border-primary bg-secondary font-serif text-2xl"
      >
        {creator.initials}
      </span>
    );
  }

  return (
    <img
      src={CREATOR_PHOTO_SRC}
      alt={creator.photoAlt}
      width={80}
      height={80}
      className="size-20 shrink-0 rounded-full border border-primary object-cover"
    />
  );
}

export function Creator() {
  return (
    <>
      <section aria-labelledby="criador-titulo" className="section-container pt-24 md:pt-36">
        <Eyebrow as="h2">
          <span id="criador-titulo">{creator.title}</span>
        </Eyebrow>
        <div className="mt-8 flex max-w-2xl flex-col items-start gap-5 sm:flex-row">
          <CreatorPhoto />
          <div className="space-y-5">
            {creator.paragraphs.map((paragraph) => (
              <p
                key={paragraph}
                className="text-pretty text-[17px] leading-[1.65] text-foreground/85"
              >
                {paragraph}
              </p>
            ))}
          </div>
        </div>
      </section>
      <Testimonials items={testimonials} />
    </>
  );
}
