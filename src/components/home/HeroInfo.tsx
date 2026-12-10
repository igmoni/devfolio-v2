"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { motion } from "motion/react";

import { instrumentSerif } from "@/config/font";
import { heroConfig } from "@/config/hero";

import { Reveal } from "../common/Reveal";
import { RimLink } from "../common/RimButton";
import SponsorRimLink from "../common/SponsorRimLink";
import LiquidHoverPreview from "./LiquidHoverPreview";
import { SocialLiquidPreview, SocialTrigger } from "./SocialLiquidPreview";

export const HeroInfo = () => {
  const { name, socialLinks, professions } = heroConfig;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!professions.length) return;

    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % professions.length);
    }, 2000);

    return () => clearInterval(interval);
  }, [professions.length]);

  return (
    <div className="mt-5 md:mt-20">
      <Reveal delay={0.3}>
        <div className="flex items-center justify-center gap-3 md:justify-start">
          <h1
            className={`${instrumentSerif.className} text-3xl font-bold italic`}
          >
            {name}
          </h1>

          <svg
            viewBox="0 0 24 24"
            className="ml-1 size-5 fill-current text-[#1D9BF0]"
            role="img"
            aria-label="Verified account"
          >
            <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.818-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.437 2.25c-.415-.165-.866-.25-1.336-.25-2.11 0-3.818 1.79-3.818 4 0 .495.083.965.238 1.4-1.272.65-2.147 2.02-2.147 3.6 0 1.457.748 2.795 1.867 3.48-.05.19-.083.39-.083.595 0 2.21 1.71 3.998 3.818 3.998.47 0 .92-.084 1.336-.25.62 1.333 1.926 2.25 3.437 2.25s2.817-.917 3.437-2.25c.415-.165.866-.25 1.336-.25 2.11 0 3.818-1.79 3.818-4 0-.205-.034-.405-.084-.595 1.12-.685 1.868-2.023 1.868-3.48zm-11.454 4.34-3.32-3.32 1.415-1.415 1.905 1.905 4.775-4.775 1.415 1.415-6.19 6.19z" />
          </svg>
        </div>
      </Reveal>

      <Reveal delay={0.4}>
        <p className="my-2 text-center text-sm text-neutral-500 md:text-left md:text-xl">
          I&apos;m a
          <span className="text-foreground relative mx-2 border border-blue-600 px-1 py-0.5">
            {" "}
            <span className="absolute -top-0.5 -left-0.5 size-1 bg-blue-500" />
            <span className="absolute -top-0.5 -right-0.5 size-1 bg-blue-500" />
            <span className="absolute -bottom-0.5 -left-0.5 size-1 bg-blue-500" />
            <span className="absolute -right-0.5 -bottom-0.5 size-1 bg-blue-500" />
            Full Stack Developer
          </span>
          &{" "}
          <span className="relative mt-3 inline-grid h-[1.5em] min-w-[11ch] text-left align-bottom font-medium text-neutral-900 md:mt-0 md:h-auto dark:text-neutral-100">
            {professions.map((profession, i) => (
              <motion.span
                key={profession}
                initial={false}
                animate={{
                  opacity: index === i ? 1 : 0,
                  filter: index === i ? "blur(0px)" : "blur(4px)",
                  y: index === i ? 0 : 5,
                }}
                transition={{ duration: 0.3 }}
                className={`col-start-1 row-start-1 whitespace-nowrap ${
                  index === i ? "relative" : "pointer-events-none absolute"
                }`}
              >
                {profession}
              </motion.span>
            ))}
          </span>
        </p>
      </Reveal>

      <Reveal delay={0.4}>
        <LiquidHoverPreview />
      </Reveal>

      <Reveal delay={0.45}>
        <div className="my-4 flex items-center gap-5">
          <RimLink href={"/contact"}>Get in touch</RimLink>
          <SponsorRimLink
            href={"https://github.com/sponsors/igmoni"}
            target="_blank"
          >
            Sponsor
          </SponsorRimLink>
        </div>
      </Reveal>

      <Reveal delay={0.5}>
        <SocialLiquidPreview placement="top" className="mx-auto my-3 md:mx-0">
          <div className="flex flex-wrap items-center justify-center gap-1.5 md:justify-start">
            {socialLinks.map((item) => {
              const Icon = item.icon;
              const slug = item.name.toLowerCase();

              return (
                <SocialTrigger
                  key={item.id}
                  href={item.value}
                  icon={<Icon className="size-7" />}
                  card={{
                    id: String(item.id),
                    label: item.name,
                    src: `/assets/${slug}.avif`,
                  }}
                />
              );
            })}
          </div>
        </SocialLiquidPreview>
      </Reveal>
    </div>
  );
};
