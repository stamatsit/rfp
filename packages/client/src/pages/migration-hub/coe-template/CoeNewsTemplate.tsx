/**
 * Coe College "News Article" page template, generated from the Figma file
 * "Coe-Website" (6rzblHKPITyv01vhYO7Dlb, frame 1:1539) and kept at its design
 * values: 1280px wide, Montserrat / EB Garamond / Figtree, Figma's own assets.
 * Header, footer and logo helpers are the same Figma components used by
 * CoeDegreeTemplate.tsx, copied here so the two templates stay independent.
 *
 * Deviations from Figma, all deliberate:
 * - Font Awesome 7 Duotone glyphs (paid font) are lucide icons at the same size and colour
 *   (alert "angle-right", blockquote "comments").
 * - The banner's diagonal stripe fill is a CSS repeating gradient, not Figma's image fill.
 * - The body is driven by content blocks: a bulleted list renders in body type when an
 *   article has one (Figma's sample has none), the left-aligned image floats so its text
 *   wraps under it as in the Figma render, and the second image is optional.
 * - Photos are each article's own photos from coe.edu, in the same slots.
 */
import { Fragment, type ReactNode } from "react"
import { ChevronRight, MessagesSquare } from "lucide-react"
import type { NewsBlock, NewsContent, NewsImage } from "./newsContent"
import imgIconFacebookStateRest from "./assets/imgIconFacebookStateRest.svg"
import imgIconLinkedInStateRest from "./assets/imgIconLinkedInStateRest.svg"
import imgIconTwitterStateRest from "./assets/imgIconTwitterStateRest.svg"
import imgVector from "./assets/imgVector.svg"
import imgVector1 from "./assets/imgVector1.svg"
import imgVector2 from "./assets/imgVector2.svg"
import imgVector3 from "./assets/imgVector3.svg"
import imgVector4 from "./assets/imgVector4.svg"
import imgVector5 from "./assets/imgVector5.svg"
import imgVector6 from "./assets/imgVector6.svg"
import imgVector7 from "./assets/imgVector7.svg"
import imgVector8 from "./assets/imgVector8.svg"
import imgVector9 from "./assets/imgVector9.svg"
import imgVector10 from "./assets/imgVector10.svg"
import imgVector11 from "./assets/imgVector11.svg"
import imgVector12 from "./assets/imgVector12.svg"
import imgSubtract from "./assets/imgSubtract.svg"
import imgImage from "./assets/imgImage.jpg"
import imgImage1 from "./assets/imgImage1.jpg"
import imgImage2 from "./assets/imgImage2.jpg"
import imgGroup from "./assets/imgGroup.svg"
import imgVector243 from "./assets/imgVector243.svg"
import imgMail from "./assets/imgMail.svg"
import imgSocialSymbols from "./assets/imgSocialSymbols.svg"
import imgArrowUpRight from "./assets/imgArrowUpRight.svg"
import imgSocialSymbols1 from "./assets/imgSocialSymbols1.svg"
import imgSocialSymbols2 from "./assets/imgSocialSymbols2.svg"
import imgVector248 from "./assets/imgVector248.svg"
import imgMail1 from "./assets/imgMail1.svg"
import imgPhone from "./assets/imgPhone.svg"
import imgMapPin from "./assets/imgMapPin.svg"
import imgVector251 from "./assets/imgVector251.svg"
import imgProperty1SearchIconStateRest from "./assets/imgProperty1SearchIconStateRest.svg"
import imgHouse from "./assets/imgHouse.svg"
import imgChevronRight1 from "./assets/imgChevronRight1.svg"
import logoColor13 from "./assets/news/logoColor13.svg"
import logoColor14 from "./assets/news/logoColor14.svg"
import logoColor15 from "./assets/news/logoColor15.svg"
import logoColor16 from "./assets/news/logoColor16.svg"
import logoColor17 from "./assets/news/logoColor17.svg"
import logoColor18 from "./assets/news/logoColor18.svg"
import logoColor19 from "./assets/news/logoColor19.svg"
import logoColor20 from "./assets/news/logoColor20.svg"
import logoColor21 from "./assets/news/logoColor21.svg"
import logoColor22 from "./assets/news/logoColor22.svg"
import logoColor23 from "./assets/news/logoColor23.svg"
import logoColor24 from "./assets/news/logoColor24.svg"
import logoColor25 from "./assets/news/logoColor25.svg"
import logoColor26 from "./assets/news/logoColor26.svg"
import logoColor27 from "./assets/news/logoColor27.svg"
import logoColor28 from "./assets/news/logoColor28.svg"
import logoColor29 from "./assets/news/logoColor29.svg"
import logoColor30 from "./assets/news/logoColor30.svg"
import logoColor31 from "./assets/news/logoColor31.svg"
import logoColor32 from "./assets/news/logoColor32.svg"
import quoteMark from "./assets/news/quoteMark.svg"

type SocialSymbolsProps = {
  className?: string;
  icon?: "Facebook" | "LinkedIn" | "Twitter";
  state?: "Rest";
};

function SocialSymbols({ className, icon = "Twitter", state = "Rest" }: SocialSymbolsProps) {
  const isLinkedInAndRest = icon === "LinkedIn" && state === "Rest";
  const isTwitterAndRest = icon === "Twitter" && state === "Rest";
  return (
    <div className={className || "relative size-[48px]"}>
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={isTwitterAndRest ? imgIconTwitterStateRest : isLinkedInAndRest ? imgIconLinkedInStateRest : imgIconFacebookStateRest} />
    </div>
  );
}

type LogoProps = {
  className?: string;
  property1?: "White";
};

function Logo({ className }: LogoProps) {
  return (
    <div className={className || "h-[40px] overflow-clip relative w-[283px]"}>
      <div className="absolute contents inset-[12.63%_0_12.18%_16.61%]">
        <div className="absolute inset-[12.63%_74.37%_12.2%_16.61%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector} />
        </div>
        <div className="absolute inset-[31.47%_65.42%_12.52%_26.46%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector1} />
        </div>
        <div className="absolute inset-[32.83%_58.71%_13.86%_35.32%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector2} />
        </div>
        <div className="absolute inset-[12.64%_45.66%_12.18%_45.32%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector3} />
        </div>
        <div className="absolute inset-[31.47%_36.68%_12.52%_55.2%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector4} />
        </div>
        <div className="absolute inset-[32.83%_29.65%_13.65%_64.46%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector5} />
        </div>
        <div className="absolute inset-[32.83%_22.91%_13.65%_71.2%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector6} />
        </div>
        <div className="absolute inset-[32.83%_16.12%_13.86%_77.91%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector7} />
        </div>
        <div className="absolute inset-[31.47%_6.9%_12.54%_85.21%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector8} />
        </div>
        <div className="absolute inset-[32.83%_0_13.86%_94.03%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector9} />
        </div>
      </div>
      <div className="absolute contents inset-[0_86.49%_0_0]">
        <div className="absolute inset-[0_86.49%_98.18%_0]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector10} />
        </div>
        <div className="absolute contents inset-[3.42%_86.49%_0_0]">
          <div className="absolute inset-[87.71%_93.46%_9.52%_6.24%]">
            <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector11} />
          </div>
          <div className="absolute inset-[84.3%_93.45%_13.14%_6.26%]">
            <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector12} />
          </div>
          <div className="absolute inset-[3.42%_86.49%_0_0]">
            <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgSubtract} />
          </div>
        </div>
      </div>
    </div>
  );
}

type LargeButtonProps = {
  className?: string;
  state?: "Rest";
};

function LargeButton({ className }: LargeButtonProps) {
  return (
    <div className={className || "bg-[var(--crimson,#801)] content-stretch flex items-center justify-center px-[64px] py-[40px] relative rounded-[10px]"}>
      <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[1.12px] uppercase whitespace-nowrap">
        APPLY TO COE
      </p>
    </div>
  );
}

function FooterDefault({ className }: { className?: string }) {
  return (
    <div className={className || "content-stretch flex flex-col isolate items-start relative w-[1280px]"}>
      <div className="content-stretch flex flex-col items-center mb-[-40px] pt-[64px] px-[64px] relative rounded-[10px] shrink-0 w-full z-[2]">
        <div className="bg-[var(--white,white)] content-stretch flex flex-col gap-[24px] items-end overflow-clip p-[64px] relative rounded-[10px] shadow-[0px_4px_30px_0px_#00000040] shrink-0 w-full">
          <div className="absolute inset-[-7.28%_-1.22%_-10.93%_49.83%]">
            <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgGroup} />
          </div>
          <div className="content-stretch flex gap-[10px] items-center justify-center pl-[40px] relative shrink-0 w-full">
            <p className="[word-break:break-word] flex-[1_0_0] font-['Montserrat'] font-semibold leading-[0] min-w-px relative text-[0px] text-[color:var(--text,#333)] tracking-[-1.38px]">
              <span className="leading-[1.1] text-[46px]">{`Become `}</span>
              <span className="font-['EB_Garamond'] font-normal italic leading-[40px] text-[54px] text-[color:var(--dark-gray,#636466)] tracking-[-1.62px]">a</span>
              <span className="leading-[1.1] text-[46px]">{` Kohawk`}</span>
            </p>
            <div className="absolute flex h-[93px] items-center justify-center left-px top-[29px] w-[202.5px]">
              <div className="-scale-y-100 flex-none rotate-180">
                <div className="h-[93px] relative w-[202.5px]">
                  <div className="absolute inset-[-0.81%_-0.37%_-0.81%_0]">
                    <img alt="" className="block max-w-none size-full" src={imgVector243} />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="content-stretch flex gap-[8px] items-start relative shrink-0">
            <LargeButton className="bg-[var(--crimson,#801)] content-stretch flex items-center justify-center px-[64px] py-[40px] relative rounded-[10px] shrink-0" />
            <div className="bg-[var(--crimson,#801)] content-stretch flex items-center justify-center px-[64px] py-[40px] relative rounded-[10px] shrink-0">
              <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[1.12px] uppercase whitespace-nowrap">
                REQUEST INFO
              </p>
            </div>
            <div className="bg-[var(--crimson,#801)] content-stretch flex items-center justify-center px-[64px] py-[40px] relative rounded-[10px] shrink-0">
              <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[1.12px] uppercase whitespace-nowrap">
                VISIT CAMPUS
              </p>
            </div>
          </div>
        </div>
      </div>
      <div className="content-stretch flex flex-col items-start relative shrink-0 z-[1]">
        <div className="bg-[var(--crimson,#801)] content-stretch flex flex-col gap-[40px] items-start pb-[64px] pt-[104px] px-[64px] relative shrink-0 w-[1280px]">
          <div className="content-stretch flex items-center justify-between relative shrink-0 w-full">
            <Logo className="h-[64px] overflow-clip relative shrink-0 w-[453px]" />
            <div className="content-stretch flex gap-[24px] h-[27px] items-center relative shrink-0">
              <div className="relative shrink-0 size-[32px]">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgMail} />
              </div>
              <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[32px] text-[color:var(--white,white)] tracking-[-0.64px] whitespace-nowrap">
                admission@coe.edu
              </p>
            </div>
          </div>
          <div className="bg-[var(--gold,#d3902f)] h-px relative shrink-0 w-full" />
          <div className="content-stretch flex gap-[40px] items-center relative shrink-0 w-[1152px]">
            <div className="h-[460px] relative shrink-0 w-[258px]">
              <div className="absolute inset-0 rounded-[10px] shadow-[0px_4px_30px_0px_#00000040]">
                <div aria-hidden className="absolute inset-0 pointer-events-none rounded-[10px]">
                  <img alt="" className="absolute max-w-none object-cover rounded-[10px] size-full" src={imgImage} />
                  <div className="absolute bg-gradient-to-t from-[#000000e6] inset-0 rounded-[10px] to-[#00000000] to-[27.391%]" />
                </div>
              </div>
              <div className="absolute content-stretch flex gap-[8px] inset-[84.35%_9.3%_5.22%_9.3%] items-center">
                <div className="relative shrink-0 size-[40px]">
                  <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgSocialSymbols} />
                </div>
                <div className="content-stretch flex flex-[1_0_0] flex-col items-start justify-center min-w-px relative">
                  <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.32px] w-full">{`Follow Us On `}</p>
                  <div className="content-stretch flex items-center relative shrink-0 w-full">
                    <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.32px] whitespace-nowrap">
                      Instagram
                    </p>
                    <div className="relative shrink-0 size-[20px]">
                      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgArrowUpRight} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="h-[460px] relative shrink-0 w-[258px]">
              <div className="absolute inset-0 rounded-[10px] shadow-[0px_4px_30px_0px_#00000040]">
                <div aria-hidden className="absolute inset-0 pointer-events-none rounded-[10px]">
                  <img alt="" className="absolute max-w-none object-cover rounded-[10px] size-full" src={imgImage1} />
                  <div className="absolute bg-gradient-to-t from-[#000000e6] inset-0 rounded-[10px] to-[#00000000] to-[27.391%]" />
                </div>
              </div>
              <div className="absolute content-stretch flex gap-[8px] inset-[84.35%_9.3%_5.22%_9.3%] items-center">
                <div className="relative shrink-0 size-[40px]">
                  <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgSocialSymbols1} />
                </div>
                <div className="content-stretch flex flex-[1_0_0] flex-col items-start justify-center min-w-px relative">
                  <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.32px] w-full">{`Follow Us On `}</p>
                  <div className="content-stretch flex items-center relative shrink-0 w-full">
                    <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.32px] whitespace-nowrap">
                      TikTok
                    </p>
                    <div className="relative shrink-0 size-[20px]">
                      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgArrowUpRight} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="h-[460px] relative shrink-0 w-[258px]">
              <div className="absolute inset-0 rounded-[10px] shadow-[0px_4px_30px_0px_#00000040]">
                <div aria-hidden className="absolute inset-0 pointer-events-none rounded-[10px]">
                  <img alt="" className="absolute max-w-none object-cover rounded-[10px] size-full" src={imgImage2} />
                  <div className="absolute bg-gradient-to-t from-[#000000e6] inset-0 rounded-[10px] to-[#00000000] to-[27.391%]" />
                </div>
              </div>
              <div className="absolute content-stretch flex gap-[8px] inset-[84.35%_9.3%_5.22%_9.3%] items-center">
                <div className="relative shrink-0 size-[40px]">
                  <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgSocialSymbols2} />
                </div>
                <div className="content-stretch flex flex-[1_0_0] flex-col items-start justify-center min-w-px relative">
                  <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.32px] w-full">{`Follow Us On `}</p>
                  <div className="content-stretch flex items-center relative shrink-0 w-full">
                    <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.32px] whitespace-nowrap">
                      YouTube
                    </p>
                    <div className="relative shrink-0 size-[20px]">
                      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgArrowUpRight} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="content-stretch flex flex-col gap-[24px] items-start relative shrink-0 w-[258px]">
              <div className="content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
                <div className="content-stretch flex flex-col items-start relative shrink-0">
                  <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[0] relative shrink-0 text-[0px] text-[color:var(--white,white)] tracking-[-1.38px] w-[258px]">
                    <span className="leading-[1.1] text-[46px]">{`Social `}</span>
                    <span className="font-['EB_Garamond'] font-normal italic leading-[40px] text-[54px] text-[color:var(--light-gray,#dcddde)] tracking-[-1.62px]">{`is `}</span>
                    <span className="leading-[1.1] text-[46px]">where it’s at.</span>
                  </p>
                </div>
                <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] min-w-full relative shrink-0 text-[18px] text-[color:var(--white,white)] tracking-[-0.36px] w-[min-content]">{`All the important stuff. `}</p>
              </div>
              <div className="h-0 relative shrink-0 w-[78px]">
                <div className="absolute inset-[-0.5px_0]">
                  <img alt="" className="block max-w-none size-full" src={imgVector248} />
                </div>
              </div>
              <div className="content-stretch flex gap-[24px] items-start relative shrink-0">
                <SocialSymbols className="relative shrink-0 size-[48px]" />
                <SocialSymbols className="relative shrink-0 size-[48px]" icon="Facebook" />
                <SocialSymbols className="relative shrink-0 size-[48px]" icon="LinkedIn" />
              </div>
            </div>
          </div>
          <div className="bg-[var(--gold,#d3902f)] h-px relative shrink-0 w-full" />
          <div className="content-stretch flex gap-[40px] items-start relative shrink-0 w-full">
            <div className="content-stretch flex flex-col gap-[24px] items-start overflow-clip relative rounded-[10px] self-stretch shrink-0 w-[258px]">
              <div className="border-0 border-[var(--green,#046a38)] border-solid content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
                <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[14px] text-[color:var(--white,white)] tracking-[2.1px] uppercase w-full">
                  CONTACT
                </p>
                <div className="content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
                  <div className="content-stretch flex gap-[24px] items-center relative shrink-0 w-full">
                    <div className="relative shrink-0 size-[16px]">
                      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgMail1} />
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        admission@coe.edu
                      </p>
                    </div>
                  </div>
                  <div className="content-stretch flex gap-[24px] items-center relative shrink-0 w-full">
                    <div className="relative shrink-0 size-[16px]">
                      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPhone} />
                    </div>
                    <a className="[word-break:break-word] block flex-[1_0_0] font-['Montserrat'] font-normal leading-[0] min-w-px relative text-[0px] text-[color:var(--white,white)] tracking-[-0.16px]" href="tel:+17349733300" target="_blank">
                      <p className="cursor-pointer leading-[1.5] text-[16px]">877.Call.Coe or 319.399.8500</p>
                    </a>
                  </div>
                  <div className="content-stretch flex gap-[24px] items-start relative shrink-0 w-full">
                    <div className="relative shrink-0 size-[16px]">
                      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgMapPin} />
                    </div>
                    <div className="content-stretch flex flex-[1_0_0] flex-col gap-[8px] items-start min-w-px relative">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] min-w-full relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] w-[min-content]">
                        1220 First Avenue NE, Cedar Rapids, IA 52402
                      </p>
                      <div className="content-stretch flex items-center justify-center relative shrink-0">
                        <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">{`Maps & Directions`}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="border-[1.5px] border-[var(--white,white)] border-solid content-stretch flex items-center justify-center px-[32px] py-[16px] relative rounded-[10px] shrink-0 w-full">
                <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[16px] text-[color:var(--white,white)] text-center tracking-[1.12px] uppercase whitespace-nowrap">{`GIVE TO COE `}</p>
              </div>
            </div>
            <div className="content-stretch flex flex-[1_0_0] flex-col gap-[24px] items-start justify-center min-w-px relative">
              <div className="border-0 border-[var(--green,#046a38)] border-solid content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
                <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[14px] text-[color:var(--white,white)] tracking-[2.1px] uppercase w-full">
                  Applying to COe college
                </p>
                <div className="content-stretch flex gap-[8px] items-start relative shrink-0 w-full">
                  <div className="h-[14px] relative shrink-0 w-[32px]">
                    <div className="absolute inset-[0_0_-3.57%_-1.56%]">
                      <img alt="" className="block max-w-none size-full" src={imgVector251} />
                    </div>
                  </div>
                  <div className="content-stretch flex flex-[1_0_0] gap-[24px] items-start min-w-px relative">
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Admission
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">{`Dates & Deadlines `}</p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">{`Tuition & Fees `}</p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">{`Scholarships & Financial Aid`}</p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Transfer
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="border-0 border-[var(--green,#046a38)] border-solid content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
                <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] min-w-full relative shrink-0 text-[14px] text-[color:var(--white,white)] tracking-[2.1px] uppercase w-[min-content]">
                  Studying at Coe college
                </p>
                <div className="content-stretch flex gap-[8px] items-start relative shrink-0">
                  <div className="h-[14px] relative shrink-0 w-[32px]">
                    <div className="absolute inset-[0_0_-3.57%_-1.56%]">
                      <img alt="" className="block max-w-none size-full" src={imgVector251} />
                    </div>
                  </div>
                  <div className="content-stretch flex gap-[24px] items-start relative shrink-0">
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        What to Study
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">{`Centers & Programs`}</p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Coe Online
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Academic Resources
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Library
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="border-0 border-[var(--green,#046a38)] border-solid content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
                <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[14px] text-[color:var(--white,white)] tracking-[2.1px] uppercase w-full">
                  Experience Coe college
                </p>
                <div className="content-stretch flex gap-[8px] items-start relative shrink-0 w-full">
                  <div className="h-[14px] relative shrink-0 w-[32px]">
                    <div className="absolute inset-[0_0_-3.57%_-1.56%]">
                      <img alt="" className="block max-w-none size-full" src={imgVector251} />
                    </div>
                  </div>
                  <div className="content-stretch flex flex-[1_0_0] gap-[24px] items-start min-w-px relative">
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Take a Tour
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Campus Life
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Athletics
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Bookstore
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Campus Calendar
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Directory
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="border-0 border-[var(--green,#046a38)] border-solid content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
                <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[14px] text-[color:var(--white,white)] tracking-[2.1px] uppercase w-full">
                  information for
                </p>
                <div className="content-stretch flex gap-[8px] items-start relative shrink-0 w-full">
                  <div className="h-[14px] relative shrink-0 w-[32px]">
                    <div className="absolute inset-[0_0_-3.57%_-1.56%]">
                      <img alt="" className="block max-w-none size-full" src={imgVector251} />
                    </div>
                  </div>
                  <div className="content-stretch flex flex-[1_0_0] gap-[24px] items-start min-w-px relative">
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Current Students
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                        Alumni
                      </p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">{`Faculty & Staff`}</p>
                    </div>
                    <div className="content-stretch flex items-center justify-center relative shrink-0">
                      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">{`Parents & Visitors`}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="bg-[var(--deep-crimson,#700000)] content-stretch flex items-center justify-between overflow-clip px-[64px] py-[8px] relative shrink-0 w-[1280px]">
          <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
            © 2026 Coe College | All rights reserved
          </p>
          <div className="content-stretch flex gap-[24px] items-center justify-end relative shrink-0">
            <div className="content-stretch flex items-center justify-center relative shrink-0">
              <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                Careers at Coe
              </p>
            </div>
            <div className="content-stretch flex items-center justify-center relative shrink-0">
              <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                Consumer Information
              </p>
            </div>
            <div className="content-stretch flex items-center justify-center relative shrink-0">
              <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.16px] whitespace-nowrap">
                Privacy Policy
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


type MainNavLinksProps = {
  className?: string;
  property1?: "Small Link" | "Big Link" | "Search Icon";
  state?: "Rest";
};

function MainNavLinks({ className, property1 = "Big Link", state = "Rest" }: MainNavLinksProps) {
  const isSearchIconAndRest = property1 === "Search Icon" && state === "Rest";
  const isSmallLinkAndRest = property1 === "Small Link" && state === "Rest";
  return (
    <div className={className || `relative ${isSearchIconAndRest ? "size-[24px]" : "content-stretch flex items-center justify-center"}`}>
      {state === "Rest" && ["Big Link", "Small Link"].includes(property1) && (
        <p className={`[word-break:break-word] font-['Montserrat'] font-semibold relative shrink-0 text-[color:var(--white,white)] whitespace-nowrap ${isSmallLinkAndRest ? "leading-[1.5] text-[16px] tracking-[-0.32px]" : "leading-[1.6] text-[18px] tracking-[1.26px]"}`}>
          {isSmallLinkAndRest ? "Athletics" : "WHAT IS COE LIKE?"}
        </p>
      )}
      {isSearchIconAndRest && <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgProperty1SearchIconStateRest} />}
    </div>
  );
}


function Alert({ text }: { text: string }) {
  return (
    <div className="bg-[var(--light-gray,#dcddde)] content-stretch flex items-center px-[64px] py-[8px] relative shrink-0 w-[1280px]">
      <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[0] relative shrink-0 text-[0px] text-[color:var(--crimson,#801)] tracking-[-0.54px] whitespace-nowrap">
        <span className="font-['Montserrat'] font-normal leading-[1.5] text-[18px] tracking-[-0.36px]">{text}</span>
        <span className="font-['Montserrat'] font-medium leading-none text-[18px]">{` `}</span>
        {/* Figma uses Font Awesome 7 Duotone "angle-right"; lucide stand-in */}
        <ChevronRight size={14} strokeWidth={2.75} className="inline-block align-[-1px]" />
      </p>
    </div>
  )
}


// ── Color logo (Figma Logo, property1="Color") ──────────────────────────────

const COLOR_LOGO: [string, string][] = [
  [logoColor13, "inset-[12.63%_74.78%_12.2%_16.35%]"],
  [logoColor14, "inset-[31.47%_65.98%_12.52%_26.03%]"],
  [logoColor15, "inset-[32.83%_59.37%_13.86%_34.75%]"],
  [logoColor16, "inset-[12.64%_46.53%_12.18%_44.6%]"],
  [logoColor17, "inset-[31.47%_37.7%_12.52%_54.32%]"],
  [logoColor18, "inset-[32.83%_30.78%_13.65%_63.42%]"],
  [logoColor19, "inset-[32.83%_24.14%_13.65%_70.06%]"],
  [logoColor20, "inset-[32.83%_17.46%_13.86%_76.66%]"],
  [logoColor21, "inset-[31.47%_8.39%_12.54%_83.84%]"],
  [logoColor22, "inset-[32.83%_1.6%_13.86%_92.52%]"],
  [logoColor23, "inset-[3.42%_86.7%_0_0]"],
  [logoColor24, "inset-[8.94%_88.38%_21.86%_1.68%]"],
  [logoColor25, "inset-[0_86.7%_98.18%_0]"],
  [logoColor26, "inset-[84.13%_94.18%_9.21%_5.37%]"],
  [logoColor27, "inset-[83.95%_93.41%_9.15%_5.99%]"],
  [logoColor28, "inset-[87.71%_93.56%_9.52%_6.14%]"],
  [logoColor29, "inset-[84.3%_93.56%_13.14%_6.16%]"],
  [logoColor30, "inset-[83.89%_92.68%_9.15%_6.76%]"],
  [logoColor31, "inset-[84.13%_92.07%_9.21%_7.47%]"],
  [logoColor32, "inset-[82.86%_0_8.05%_98.73%]"],
]

function ColorLogo({ className }: { className?: string }) {
  return (
    <div className={className || "h-[40px] overflow-clip relative w-[283px]"}>
      <div className="-translate-x-1/2 absolute aspect-[284/39] bottom-0 left-1/2 overflow-clip top-[2.5%]">
        {COLOR_LOGO.map(([src, inset]) => (
          <div key={inset} className={`absolute ${inset}`}>
            <img alt="" className="absolute block inset-0 max-w-none size-full" src={src} />
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Content-driven sections (classes copied from the Figma frame 1:1539) ────

const BODY = "[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] text-[18px] text-[color:var(--dark-gray,#333)] tracking-[-0.36px]"
const LINK = "[text-decoration-skip-ink:none] decoration-solid text-[color:var(--crimson,#801)] underline"

/** Render `[label](url)` links inside verbatim text. */
function Inline({ text }: { text: string }) {
  const parts: ReactNode[] = []
  const re = /\[([^\]]+)\]\(([^)]+)\)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    parts.push(<a key={m.index} href={m[2]} className={LINK}>{m[1]}</a>)
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}

function Photo({ image, className }: { image: NewsImage; className: string }) {
  return (
    <div className={`${className} relative rounded-[10px] shadow-[0px_4px_30px_0px_#00000040] shrink-0`}>
      <img
        alt={image.alt}
        className="absolute inset-0 max-w-none object-cover pointer-events-none rounded-[10px] size-full"
        style={image.position ? { objectPosition: image.position } : undefined}
        src={image.src}
      />
    </div>
  )
}

function BlockQuote({ text }: { text: string }) {
  return (
    <div className="relative shrink-0 w-full">
      <div className="absolute h-[53px] left-0 top-[10px] w-[80px]">
        <div className="absolute inset-[-0.94%_0_-0.94%_-0.63%]">
          <img alt="" className="block max-w-none size-full" src={quoteMark} />
        </div>
      </div>
      {/* Figma uses Font Awesome 7 Duotone "comments"; lucide stand-in */}
      <MessagesSquare aria-hidden size={24} strokeWidth={1.75} className="absolute left-[48px] top-0 text-[color:var(--teal,#00647d)]" />
      <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] pl-[99px] pt-[40px] relative text-[28px] text-[color:var(--dark-gray,#333)] tracking-[-0.56px]">
        {`“${text}”`}
      </p>
    </div>
  )
}

function Block({ block }: { block: NewsBlock }) {
  switch (block.kind) {
    case "p":
      return <p className={`${BODY} w-full`}><Inline text={block.text} /></p>
    case "list":
      return (
        <ul className={`${BODY} flex flex-col gap-[13.5px] list-disc pl-[27px] w-full`}>
          {block.items.map((item) => (
            <li key={item}><Inline text={item} /></li>
          ))}
        </ul>
      )
    case "quote":
      return <BlockQuote text={block.text} />
    case "leftImage":
      return (
        <div className="flow-root w-full">
          <Photo image={block.image} className="float-left h-[247px] mb-[8px] mr-[24px] w-[357px]" />
          {block.paragraphs.map((p, i) => (
            <Fragment key={i}>
              {i > 0 && <p className={BODY}>&nbsp;</p>}
              <p className={BODY}><Inline text={p} /></p>
            </Fragment>
          ))}
        </div>
      )
  }
}

/** Figma keeps body paragraphs in one text box with an empty 27px line between them. */
function Body({ blocks }: { blocks: NewsBlock[] }) {
  const out: ReactNode[] = []
  let run: NewsBlock[] = []
  const flush = () => {
    if (!run.length) return
    const r = run
    out.push(
      <div key={`run-${out.length}`} className="flex flex-col gap-[27px] w-full">
        {r.map((b, i) => <Block key={i} block={b} />)}
      </div>,
    )
    run = []
  }
  blocks.forEach((b, i) => {
    if (b.kind === "quote" || b.kind === "leftImage") {
      flush()
      out.push(<Block key={`b-${i}`} block={b} />)
    } else run.push(b)
  })
  flush()
  return <>{out}</>
}

const STRIPES = "repeating-linear-gradient(135deg, #F5E5CF 0px, #F5E5CF 1px, transparent 1px, transparent 7.07px)"

export function CoeNewsTemplate({ content: c }: { content: NewsContent }) {
  return (
    <div className="bg-white relative w-[1280px]">
      <div className="content-stretch flex flex-col items-start w-[1280px]">
        <Alert text={c.alert} />

        {/* Pathways Banner */}
        <div
          data-section="banner"
          className="content-stretch flex flex-col items-start relative shrink-0 w-[1280px]"
          style={{ backgroundImage: `linear-gradient(0deg, rgba(255,255,255,0) 75.596%, #fff 100%), ${STRIPES}` }}
        >
          <div className="bg-gradient-to-b content-stretch flex from-[#ffffffcc] from-[39.779%] h-[179px] items-end justify-between pb-[64px] pt-[24px] px-[64px] relative shrink-0 to-[#ffffff00] w-full">
            <div className="h-[65px] overflow-clip relative shrink-0 w-[258px]">
              <ColorLogo className="absolute aspect-[679.530029296875/95.95999908447266] left-0 overflow-clip right-0 top-[16px]" />
            </div>
            <div className="content-stretch flex flex-col gap-[16px] items-end relative shrink-0">
              <div className="[word-break:break-word] content-stretch flex gap-[8px] items-center justify-center leading-none relative shrink-0 text-[14px] tracking-[-0.28px] whitespace-nowrap">
                <p className="font-['Montserrat'] font-medium relative shrink-0 text-[color:var(--crimson,#801)]">Apply</p>
                <p className="font-['Figtree'] font-normal relative shrink-0 text-[color:var(--gold,#d3902f)]">|</p>
                <p className="font-['Montserrat'] font-medium relative shrink-0 text-[color:var(--crimson,#801)]">Request Info</p>
                <p className="font-['Figtree'] font-normal relative shrink-0 text-[color:var(--gold,#d3902f)]">|</p>
                <p className="font-['Montserrat'] font-medium relative shrink-0 text-[color:var(--crimson,#801)]">Visit</p>
              </div>
              <div className="bg-[var(--crimson,#801)] content-stretch flex gap-[24px] items-center px-[32px] py-[16px] relative rounded-[10px] shrink-0">
                <div className="content-stretch flex items-center justify-center relative shrink-0">
                  <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.6] relative shrink-0 text-[18px] text-[color:var(--white,white)] tracking-[1.26px] whitespace-nowrap">WHAT CAN I STUDY?</p>
                </div>
                <MainNavLinks className="content-stretch flex items-center justify-center relative shrink-0" />
                <div className="content-stretch flex items-center justify-center relative shrink-0">
                  <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[-0.32px] whitespace-nowrap">{`Admission & Cost`}</p>
                </div>
                <MainNavLinks className="content-stretch flex items-center justify-center relative shrink-0" property1="Small Link" />
                <MainNavLinks className="relative shrink-0 size-[24px]" property1="Search Icon" />
              </div>
            </div>
          </div>
          <div className="content-stretch flex flex-col gap-[8px] items-start pb-[64px] px-[64px] relative shrink-0 w-full">
            <h1 className="[word-break:break-word] font-['Montserrat'] font-semibold leading-none relative shrink-0 text-[56px] text-[color:var(--crimson,#801)] tracking-[-1.12px] w-full">{c.title}</h1>
            <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[18px] text-[color:var(--dark-gray,#333)] tracking-[-0.36px] w-full">{c.date}</p>
          </div>
        </div>

        {/* Breadcrumb */}
        <div className="content-stretch flex gap-[8px] items-center pt-[24px] px-[64px] relative shrink-0 w-full">
          <div className="relative shrink-0 size-[20px]">
            <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgHouse} />
          </div>
          <div className="relative shrink-0 size-[16px]">
            <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight1} />
          </div>
          <p className={`[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] tracking-[-0.32px] whitespace-nowrap ${LINK}`}>...</p>
          <div className="relative shrink-0 size-[16px]">
            <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight1} />
          </div>
          <p className={`[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] tracking-[-0.32px] whitespace-nowrap ${LINK}`}>{`News & Features`}</p>
          <div className="relative shrink-0 size-[16px]">
            <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight1} />
          </div>
          <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] min-w-0 relative text-[16px] text-[color:var(--dark-gray,#333)] tracking-[-0.32px]">{c.title}</p>
        </div>

        {/* WYSIWYG */}
        <div data-section="body" className="content-stretch flex flex-col gap-[40px] items-start p-[64px] relative shrink-0 w-full">
          <div className="content-stretch flex gap-[24px] items-start relative shrink-0 w-full">
            <div className="[word-break:break-word] content-stretch flex flex-[1_0_0] flex-col font-['Montserrat'] font-normal gap-[8px] items-start min-w-px relative text-[color:var(--dark-gray,#333)]">
              <p className="leading-[1.5] relative shrink-0 text-[28px] tracking-[-0.56px] w-full">{c.intro}</p>
              <p className="leading-[1.5] relative shrink-0 text-[18px] tracking-[-0.36px] w-full"><Inline text={c.lead} /></p>
            </div>
            <Photo image={c.rightImage} className="h-[388px] w-[562px]" />
          </div>
          <Body blocks={c.body} />
          <div className="border-[var(--gold,#d3902f)] border-solid border-t content-stretch flex gap-[8px] items-center pt-[24px] relative shrink-0 w-full">
            <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.5] relative shrink-0 text-[16px] text-black tracking-[-0.32px] whitespace-nowrap">Category</p>
            {c.categories.map((cat) => (
              <div key={cat} className="bg-[var(--white,white)] border border-[var(--crimson,#801)] border-solid content-stretch flex items-center justify-center px-[16px] py-[8px] relative rounded-[10px] shrink-0">
                <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[14px] text-[color:var(--crimson,#801)] tracking-[2.1px] uppercase whitespace-nowrap">{cat}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Related Programs */}
        <div data-section="related" className="bg-[var(--crimson,#801)] content-stretch flex gap-[40px] items-center p-[64px] relative shrink-0 w-full">
          <div className="[word-break:break-word] content-stretch flex flex-col items-start relative shrink-0 w-[357px]">
            <p className="font-['EB_Garamond'] font-normal italic leading-[40px] relative shrink-0 text-[54px] text-[color:var(--light-gray,#dcddde)] tracking-[-1.62px] w-full">Related</p>
            <p className="font-['Montserrat'] font-semibold leading-[1.1] relative shrink-0 text-[46px] text-[color:var(--white,white)] tracking-[-1.38px] w-full">Programs</p>
          </div>
          <div className="content-stretch flex flex-[1_0_0] gap-[8px] items-stretch min-w-px relative">
            {c.related.map((r, i) => {
              const last = i === c.related.length - 1
              return (
                <a
                  key={r.label}
                  href={r.href}
                  className={`content-stretch flex flex-[1_0_0] items-center min-h-[48px] min-w-px px-[24px] py-[16px] relative rounded-[10px] ${last ? "bg-[var(--white,white)]" : "border border-[var(--light-gray,#dcddde)] border-solid"}`}
                >
                  <span className={`[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative text-[20px] tracking-[-0.4px] ${last ? "text-[color:var(--crimson,#801)]" : "text-[color:var(--white,white)]"}`}>{r.label}</span>
                </a>
              )
            })}
          </div>
        </div>

        <FooterDefault className="content-stretch flex flex-col h-[1522px] isolate items-start relative shrink-0 w-full z-[1]" />
      </div>
    </div>
  )
}
