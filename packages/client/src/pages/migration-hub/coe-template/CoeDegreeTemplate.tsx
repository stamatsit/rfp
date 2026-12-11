/**
 * Coe College "Degree Detail" page template, generated from the Figma file
 * "Coe-Website" (6rzblHKPITyv01vhYO7Dlb, frame 1:2590) and kept at its design
 * values: 1280px wide, Montserrat / EB Garamond / Figtree, Figma's own assets.
 *
 * Deviations from Figma, all deliberate:
 * - Font Awesome 7 Duotone glyphs (paid font) are lucide icons at the same size and colour.
 * - Banner and testimonial photos are Coe Nursing photos from coe.edu, in the same slots.
 * - Accordions open and close; Figma only shows the closed state.
 */
import { createContext, useContext, useState, type ReactNode } from "react"
import { ChevronRight } from "lucide-react"
import type { Accent, DegreeContent } from "./nursingContent"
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
import imgEllipse2 from "./assets/imgEllipse2.svg"
import imgVector252 from "./assets/imgVector252.svg"
import imgChevronRight from "./assets/imgChevronRight.svg"
import imgProperty1SearchIconStateRest from "./assets/imgProperty1SearchIconStateRest.svg"
import imgCoe202504603 from "./assets/imgCoe202504603.jpg"
import imgIFrame from "./assets/imgIFrame.png"
import timelineStripes from "./assets/timeline-stripes.png"
import imgHouse from "./assets/imgHouse.svg"
import imgChevronRight1 from "./assets/imgChevronRight1.svg"
import imgChevronDown from "./assets/imgChevronDown.svg"
import imgVector244 from "./assets/imgVector244.svg"
import imgChevronLeft from "./assets/imgChevronLeft.svg"
import imgChevronRight2 from "./assets/imgChevronRight2.svg"
import imgChevronRight3 from "./assets/imgChevronRight3.svg"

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

type DividerProps = {
  className?: string;
  background?: "White" | "Crimson";
};

function Divider({ className, background = "White" }: DividerProps) {
  const isCrimson = background === "Crimson";
  return (
    <div className={className || `content-stretch flex flex-col items-start px-[64px] relative w-[1280px] ${isCrimson ? "bg-[var(--crimson,#801)]" : "bg-[var(--white,white)]"}`}>
      <div className="bg-[var(--gold,#d3902f)] h-px relative shrink-0 w-[1152px]" />
    </div>
  );
}

function TimelinePin({ className }: { className?: string }) {
  return (
    <div className={className || "content-stretch flex flex-col items-center relative w-[24px]"}>
      <div className="bg-[var(--white,white)] border border-[var(--gold,#d3902f)] border-solid content-stretch flex h-[24px] items-start p-[8px] relative rounded-[12px] shrink-0 w-full">
        <div className="relative shrink-0 size-[8px]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgEllipse2} />
        </div>
      </div>
      <div className="bg-[var(--gold,#d3902f)] h-[24px] relative shrink-0 w-px" />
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


// ── Content-driven sections (classes copied from the Figma frame 1:2590) ─────

const ACCENT: Record<Accent, string> = {
  crimson: "var(--crimson,#801)",
  gold: "var(--gold,#d3902f)",
  teal: "var(--teal,#00647d)",
}

/** QA markers drawn over the page only while the Checks panel is open. */
const MARK = "outline outline-2 outline-dashed outline-[#F79009] outline-offset-4 rounded-[2px]"
const MARK_INLINE = "bg-[#FEF0C7] rounded-[2px] shadow-[0_0_0_2px_#FEF0C7]"

/** field path -> text to highlight ("*" outlines the whole element) */
const HighlightCtx = createContext<Map<string, string[]>>(new Map())

/** Click-to-edit: the field being written, and a handler that jumps the editor to a clicked slot. */
const EditCtx = createContext<{ active?: string; onPick?: (path: string) => void }>({})

/** Wraps a slot so the writer can click it on the page; outlines the one being edited. */
function Slot({ p, children, block }: { p: string; children: ReactNode; block?: boolean }) {
  const { active, onPick } = useContext(EditCtx)
  if (!onPick) return <>{children}</>
  const on = active === p
  return (
    <span
      data-field={p}
      onClick={(e) => {
        e.stopPropagation()
        onPick(p)
      }}
      className={`${block ? "inline-block max-w-full" : ""} cursor-text rounded-[3px] transition-[outline-color] outline-offset-[6px] ${on ? "outline outline-2 outline-[#6366f1]" : "hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#818cf8]"}`}
    >
      {children}
    </span>
  )
}

/** Split `*word*` markers into plain and italic-accent segments. */
function segments(text: string) {
  return text.split(/(\*[^*]+\*)/).filter(Boolean).map((p) => (p.startsWith("*") && p.endsWith("*") ? { t: p.slice(1, -1), i: true } : { t: p, i: false }))
}

function markInline(text: string, needles: string[]): ReactNode {
  const ns = needles.filter((n) => n !== "*" && n && text.includes(n))
  if (!ns.length) return text
  const re = new RegExp(`(${ns.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`)
  return text.split(re).map((part, i) => (ns.includes(part) ? <span key={i} className={MARK_INLINE}>{part}</span> : part))
}

/** Plain text slot, highlighted when the checks flag it. */
function T({ p, children }: { p: string; children: string }) {
  const needles = useContext(HighlightCtx).get(p) ?? []
  const body = markInline(children, needles)
  return <Slot p={p}>{needles.includes("*") ? <span className={MARK}>{body || "\u00a0"}</span> : body}</Slot>
}

/** Heading slot with `*italic*` accents, in the template's two type styles. */
function H({ p, text, italic, plain }: { p: string; text: string; italic: string; plain: string }) {
  const needles = useContext(HighlightCtx).get(p) ?? []
  const parts = segments(text).map((s, i) =>
    s.i ? (
      <span key={i} className={`${italic} ${needles.includes(s.t) ? MARK : ""}`}>{s.t}</span>
    ) : (
      <span key={i} className={plain}>{markInline(s.t, needles)}</span>
    ),
  )
  return <Slot p={p} block>{needles.includes("*") ? <span className={MARK}>{parts}</span> : parts}</Slot>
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

function Testimonial({ c }: { c: DegreeContent["testimonial"] }) {
  return (
    <div className="bg-[var(--crimson,#801)] content-stretch flex gap-[40px] isolate items-center p-[64px] relative shrink-0 w-full">
      <div className="h-[285px] relative rounded-[10px] shadow-[0px_4px_30px_0px_#00000040] shrink-0 w-[159px] z-[2]">
        <div aria-hidden className="absolute inset-0 pointer-events-none rounded-[10px]">
          <img alt="" className="absolute max-w-none object-cover rounded-[10px] size-full" src={c.photo} />
          <div className="absolute inset-0 rounded-[10px]" style={{ backgroundImage: "linear-gradient(0.13674873300919899deg, rgba(0, 0, 0, 0.9) 0%, rgba(0, 0, 0, 0) 22.623%)" }} />
        </div>
      </div>
      <div className="content-stretch flex flex-[1_0_0] flex-col gap-[24px] items-start min-w-px relative z-[1]">
        <div className="content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
          <div className="absolute h-0 left-[-59px] top-[9px] w-[46px]">
            <div className="absolute inset-[-0.5px_0]">
              <img alt="" className="block max-w-none size-full" src={imgVector252} />
            </div>
          </div>
          <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[16px] text-[color:var(--light-gray,#dcddde)] tracking-[1.12px] uppercase whitespace-nowrap"><T p="testimonial.name">{c.name}</T></p>
          <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] min-w-full relative shrink-0 text-[32px] text-[color:var(--white,white)] tracking-[-0.64px] w-[min-content]"><T p="testimonial.quote">{c.quote}</T></p>
          <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] min-w-full relative shrink-0 text-[18px] text-[color:var(--white,white)] tracking-[-0.36px] w-[min-content]"><T p="testimonial.body">{c.body}</T></p>
        </div>
        <div className="content-stretch flex items-center justify-center relative rounded-[10px] shrink-0">
          <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.5] relative shrink-0 text-[18px] text-[color:var(--white,white)] tracking-[-0.36px] whitespace-nowrap"><T p="testimonial.cta">{c.cta}</T></p>
          <div className="relative shrink-0 size-[20px]">
            <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight} />
          </div>
        </div>
      </div>
    </div>
  )
}

function FactFeature({ c }: { c: DegreeContent["facts"] }) {
  return (
    <div className="bg-[var(--white,white)] content-stretch flex flex-col gap-[40px] items-start p-[64px] relative shrink-0 w-full">
      <div className="[word-break:break-word] content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
        <p className="font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[32px] text-[color:var(--crimson,#801)] tracking-[-0.64px] w-full"><T p="facts.heading">{c.heading}</T></p>
        <p className="font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[18px] text-[color:var(--text,#333)] tracking-[-0.36px] w-full"><T p="facts.description">{c.description}</T></p>
      </div>
      <div className="bg-[var(--white,white)] drop-shadow-[0px_4px_15px_#00000040] gap-x-[40px] gap-y-[40px] grid grid-cols-[repeat(2,minmax(0,1fr))] grid-rows-[repeat(3,fit-content(100%))] p-[64px] relative rounded-[10px] shrink-0 w-full">
        {c.items.map((item, i) => {
          const Icon = item.icon
          return (
            <div key={i} className="content-stretch flex flex-col gap-[24px] items-start justify-self-stretch relative self-start shrink-0">
              {/* Figma uses Font Awesome 7 Duotone Thin glyphs at 72px; lucide stand-ins */}
              <Icon size={72} strokeWidth={0.7} color={ACCENT[item.color]} className="shrink-0" />
              <div className="content-stretch flex flex-col gap-[8px] items-start relative shrink-0">
                <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[18px] text-[color:var(--text,#333)] tracking-[-0.36px] w-[491px]">
                  <T p={`facts.items.${i}.text`}>{item.text}</T>
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Accordions({ c }: { c: DegreeContent["learn"] }) {
  const [open, setOpen] = useState<number | null>(null)
  const hl = useContext(HighlightCtx)
  const { active } = useContext(EditCtx)
  const last = c.items.length - 1
  return (
    <div className="bg-[var(--crimson,#801)] content-stretch flex flex-col gap-[40px] items-start justify-center p-[64px] relative shrink-0 w-[1280px]">
      <div className="[word-break:break-word] content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-[1152px]">
        <p className="font-['Montserrat'] font-semibold leading-[0] relative shrink-0 text-[0px] text-[color:var(--text,#333)] tracking-[-1.2px] w-full">
          <H p="learn.heading" text={c.heading} italic="font-['EB_Garamond'] font-normal italic leading-[40px] text-[54px] text-[color:var(--light-gray,#dcddde)] tracking-[-1.62px]" plain="leading-[1.1] text-[46px] text-[color:var(--white,white)] tracking-[-1.38px]" />
        </p>
        <p className="font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[18px] text-white tracking-[-0.36px] w-full"><T p="learn.description">{c.description}</T></p>
      </div>
      <div className="content-stretch flex flex-col items-start relative shrink-0 w-[1152px]">
        {c.items.map((item, i) => (
          <div
            key={item.title}
            className={`border border-[var(--gold,#d3902f)] border-solid content-stretch flex flex-col gap-[24px] items-start px-[32px] py-[16px] relative shrink-0 w-full ${i === 0 ? "rounded-tl-[10px] rounded-tr-[10px]" : ""} ${i === last ? "rounded-bl-[10px] rounded-br-[10px]" : ""}`}
          >
            <button type="button" onClick={() => setOpen(open === i ? null : i)} className="content-stretch flex gap-[24px] items-center relative shrink-0 w-full text-left cursor-pointer">
              <div className={`relative shrink-0 size-[32px] transition-transform ${open === i ? "rotate-180" : ""}`}>
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronDown} />
              </div>
              <div className="content-stretch flex flex-[1_0_0] flex-col items-center justify-center min-w-px relative">
                <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[24px] text-[color:var(--white,white)] tracking-[-0.72px] w-full"><T p={`learn.items.${i}.title`}>{item.title}</T></p>
              </div>
            </button>
            {/* flagged bodies, and the one being written, open so the change is visible */}
            {(open === i || (hl.get(`learn.items.${i}.body`)?.length ?? 0) > 0 || active === `learn.items.${i}.body`) && (
              <p className="font-['Montserrat'] font-normal leading-[1.5] text-[18px] text-white tracking-[-0.36px] pl-[56px]"><T p={`learn.items.${i}.body`}>{item.body}</T></p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function TimelineItem({ year, index }: { year: { title: string; courses: string[] }; index: number }) {
  return (
    <div className="content-stretch flex flex-[1_0_0] flex-col gap-[24px] h-full items-start min-w-px relative">
      <TimelinePin className="content-stretch flex flex-col items-center relative shrink-0 w-[24px]" />
      <div className="[word-break:break-word] content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
        <p className="font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[22px] text-[color:var(--crimson,#801)] tracking-[-0.44px] w-full">{year.title}</p>
        {year.courses.map((course, i) => (
          <p key={i} className="font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--text,#333)] tracking-[-0.16px] w-full"><T p={`plan.years.${index}.courses`}>{course}</T></p>
        ))}
      </div>
    </div>
  )
}

export type SectionId = "banner" | "intro" | "facts" | "learn" | "testimonial" | "plan" | "careers" | "faculty"

/**
 * The Coe "Degree Detail" page, 1280px wide, as designed in Figma.
 * `highlights` maps field paths to text the checks flagged (shown only while Checks is open).
 */
export function CoeDegreeTemplate({
  content: c,
  highlights,
  active,
  onPick,
}: {
  content: DegreeContent
  highlights: Map<string, string[]>
  /** Field path being edited, outlined on the page. */
  active?: string
  /** When set, every slot is clickable and reports its field path. */
  onPick?: (path: string) => void
}) {
  return (
    <EditCtx.Provider value={{ active, onPick }}>
    <HighlightCtx.Provider value={highlights}>
    <div className="bg-white relative w-[1280px]">
      <div className="content-stretch flex flex-col items-start w-[1280px]">
        <Alert text={c.alert} />
        <div data-section="banner" className="content-stretch flex flex-col h-[720px] items-start relative shrink-0 w-[1280px]">
          <div className="absolute content-stretch flex h-[720px] items-start justify-between left-0 top-0 w-[1280px]">
            <div className="h-[720px] overflow-clip relative shrink-0 w-[660px]">
              <div className="absolute blur-[12.5px] h-[756px] left-[-44px] top-0 w-[751px]">
                <div aria-hidden className="absolute inset-0 pointer-events-none">
                  <div className="absolute inset-0 overflow-hidden">
                    <img alt="" className="absolute h-full left-[-25.41%] max-w-none top-0 w-[150.81%]" src={imgCoe202504603} />
                  </div>
                  <div className="absolute bg-[#1e1e1ebf] inset-0" />
                </div>
              </div>
            </div>
            <div className="h-[720px] relative shrink-0 w-[620px]">
              <img alt="" className="absolute inset-0 max-w-none object-cover object-bottom pointer-events-none size-full" src={c.banner.image} />
            </div>
          </div>
          <div className="bg-gradient-to-b content-stretch flex from-[#000000b8] from-[39.779%] items-end justify-between pb-[64px] pt-[24px] px-[64px] relative shrink-0 to-[#00000000] w-full">
            <div className="h-[65px] overflow-clip relative shrink-0 w-[258px]">
              <Logo className="absolute aspect-[679.530029296875/95.95999908447266] left-0 overflow-clip right-0 top-[16px]" />
            </div>
            <div className="content-stretch flex flex-col gap-[16px] items-end relative shrink-0">
              <div className="[word-break:break-word] content-stretch flex gap-[8px] items-center justify-center leading-none relative shrink-0 text-[14px] tracking-[-0.28px] whitespace-nowrap">
                <p className="font-['Montserrat'] font-medium relative shrink-0 text-[color:var(--white,white)]">Apply</p>
                <p className="font-['Figtree'] font-normal relative shrink-0 text-[color:var(--gold,#d3902f)]">|</p>
                <p className="font-['Montserrat'] font-medium relative shrink-0 text-[color:var(--white,white)]">Request Info</p>
                <p className="font-['Figtree'] font-normal relative shrink-0 text-[color:var(--gold,#d3902f)]">|</p>
                <p className="font-['Montserrat'] font-medium relative shrink-0 text-[color:var(--white,white)]">Visit</p>
              </div>
              <div className="bg-[var(--crimson,#801)] content-stretch flex gap-[24px] items-center px-[32px] py-[16px] relative rounded-[10px] shrink-0">
                <div className="border-[var(--gold,#d3902f)] border-b border-solid content-stretch flex items-center justify-center relative shrink-0">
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
          <div className="content-stretch flex flex-[1_0_0] flex-col gap-[24px] items-start min-h-px pl-[64px] pr-[660px] relative w-full">
            <div className="[word-break:break-word] content-stretch flex flex-col font-['Montserrat'] font-semibold gap-[8px] items-start relative shrink-0 text-[color:var(--light-gray,#dcddde)] w-full">
              <p className="leading-[1.2] relative shrink-0 text-[16px] tracking-[1.12px] uppercase w-full"><T p="banner.format">{c.banner.format}</T></p>
              <p className="leading-[0] relative shrink-0 text-[56px] tracking-[-1.12px] w-full">
                <H p="banner.h1" text={c.banner.h1} italic="font-['EB_Garamond'] font-normal italic leading-none" plain="leading-none text-[color:var(--white,white)]" />
              </p>
            </div>
            <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] min-w-full relative shrink-0 text-[18px] text-[color:var(--white,white)] tracking-[-0.36px] w-[min-content]"><T p="banner.description">{c.banner.description}</T></p>
            <div className="bg-[var(--crimson,#801)] content-stretch flex gap-[24px] items-center justify-center px-[32px] py-[16px] relative rounded-[10px] shrink-0">
              <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[1.12px] uppercase whitespace-nowrap"><T p="banner.button">{c.banner.button}</T></p>
            </div>
          </div>
        </div>

        <div className="content-stretch flex items-center justify-between pt-[24px] px-[64px] relative shrink-0 w-[1280px]">
          <div className="content-stretch flex gap-[8px] items-center relative shrink-0">
            <div className="relative shrink-0 size-[20px]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgHouse} />
            </div>
            <div className="relative shrink-0 size-[16px]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight1} />
            </div>
            <p className="[text-underline-position:from-font] [word-break:break-word] decoration-from-font decoration-solid font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--crimson,#801)] tracking-[-0.16px] underline whitespace-nowrap">...</p>
            <div className="relative shrink-0 size-[16px]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight1} />
            </div>
            <p className="[text-underline-position:from-font] [word-break:break-word] decoration-from-font decoration-solid font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--crimson,#801)] tracking-[-0.16px] underline whitespace-nowrap">{c.breadcrumb.parent}</p>
            <div className="relative shrink-0 size-[16px]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight1} />
            </div>
            <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--text,#333)] tracking-[-0.16px] whitespace-nowrap">{c.breadcrumb.current}</p>
          </div>
        </div>

        <div data-section="intro" className="[word-break:break-word] content-stretch flex flex-col gap-[24px] items-start p-[64px] relative shrink-0 w-[1280px]">
          <p className="font-['Montserrat'] font-semibold leading-[0] relative shrink-0 text-[0px] text-[color:var(--crimson,#801)] tracking-[-1.38px] w-full">
            <H p="intro.h2" text={c.intro.h2} italic="font-['EB_Garamond'] font-normal italic leading-[40px] text-[54px] text-[color:var(--dark-gray,#636466)] tracking-[-1.62px]" plain="leading-[1.1] text-[46px]" />
          </p>
          <p className="font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[18px] text-[color:var(--text,#333)] tracking-[-0.36px] w-full">
            <T p="intro.body">{c.intro.body}</T>
          </p>
        </div>
        <Divider className="bg-[var(--white,white)] content-stretch flex flex-col items-start px-[64px] relative shrink-0 w-[1280px]" />
        <div data-section="facts" className="w-full">
          <FactFeature c={c.facts} />
        </div>
        <div data-section="learn">
          <Accordions c={c.learn} />
        </div>
        <Divider background="Crimson" className="bg-[var(--crimson,#801)] content-stretch flex flex-col items-start px-[64px] relative shrink-0 w-[1280px]" />
        <div data-section="testimonial" className="w-full">
          <Testimonial c={c.testimonial} />
        </div>

        <div data-section="plan" className="content-stretch flex flex-col items-end p-[64px] relative shrink-0 w-full">
          {/* Frame pattern fill, taken from Figma's render (the code export omits pattern fills); the bottom edge is the same band rotated 180°, as in Figma */}
          <img alt="" src={timelineStripes} className="absolute left-0 top-0 h-[110px] w-[1280px] pointer-events-none select-none" />
          <img alt="" src={timelineStripes} className="absolute left-0 bottom-0 h-[110px] w-[1280px] rotate-180 pointer-events-none select-none" />
          <div className="content-stretch flex flex-col items-end mb-[-35px] py-[64px] relative rounded-[10px] shrink-0 w-full">
            <div className="content-stretch flex gap-[10px] items-center justify-center pl-[40px] relative shrink-0 w-full">
              <p className="[word-break:break-word] flex-[1_0_0] font-['Montserrat'] font-semibold leading-[1.1] min-w-px relative text-[46px] text-[color:var(--crimson,#801)] tracking-[-1.38px]"><T p="plan.heading">{c.plan.heading}</T></p>
              <div className="absolute flex h-[64px] items-center justify-center left-[-1px] top-[29px] w-[1152px]">
                <div className="-scale-y-100 flex-none rotate-180">
                  <div className="h-[64px] relative w-[1152px]">
                    <div className="absolute inset-[-0.78%_0]">
                      <img alt="" className="block max-w-none size-full" src={imgVector244} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="grid-rows-[max-content] inline-grid leading-[0] place-items-start relative shrink-0 w-full">
            <div className="col-1 content-stretch flex gap-[24px] items-center justify-center ml-0 mt-0 relative row-1 w-full">
              <button type="button" className="border-[1.5px] border-[var(--dark-gray,#636466)] border-solid content-stretch cursor-pointer flex items-center justify-center opacity-50 px-[32px] py-[16px] relative rounded-[10px] shrink-0 size-[60px]">
                <div className="relative shrink-0 size-[24px]">
                  <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronLeft} />
                </div>
              </button>
              {c.plan.years.map((year, i) => (
                <div key={year.title} className="flex flex-[1_0_0] flex-row items-center self-stretch">
                  <TimelineItem year={year} index={i} />
                </div>
              ))}
              <button type="button" className="bg-[var(--crimson,#801)] border-[1.5px] border-[var(--crimson,#801)] border-solid content-stretch cursor-pointer flex items-center justify-center px-[32px] py-[16px] relative rounded-[10px] shrink-0 size-[60px]">
                <div className="relative shrink-0 size-[24px]">
                  <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight2} />
                </div>
              </button>
            </div>
          </div>
        </div>

        <div data-section="careers" className="content-stretch flex flex-col gap-[24px] items-start p-[64px] relative shrink-0 w-full">
          <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.1] relative shrink-0 text-[46px] text-[color:var(--crimson,#801)] tracking-[-1.38px] w-[1158px]">{c.careers.heading}</p>
          <div className="bg-white content-stretch flex gap-[24px] items-start relative shrink-0 w-[1152px]">
            <div className="[word-break:break-word] content-stretch flex flex-[1_0_0] flex-col gap-[24px] items-start min-w-px relative">
              <div className="content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
                <p className="font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[32px] text-[color:var(--crimson,#801)] tracking-[-0.64px] w-[1158px]"><T p="careers.h3">{c.careers.h3}</T></p>
                <p className="font-['Montserrat'] font-normal leading-[1.5] min-w-full relative shrink-0 text-[18px] text-[color:var(--text,#333)] tracking-[-0.36px] w-[min-content]"><T p="careers.body">{c.careers.body}</T></p>
              </div>
              <div className="content-stretch flex flex-col gap-[8px] items-start justify-center relative shrink-0 w-[774px]">
                <p className="font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[24px] text-[color:var(--crimson,#801)] tracking-[-0.72px] w-[258px]"><T p="careers.pathsHeading">{c.careers.pathsHeading}</T></p>
                <div className="font-['Montserrat'] font-normal leading-[0] min-w-full relative shrink-0 text-[18px] text-[color:var(--text,#333)] tracking-[-0.36px] w-[min-content]">
                  {c.careers.paths.map((p, i) => (
                    <p key={i} className={`leading-[1.5] ${i < c.careers.paths.length - 1 ? "mb-0" : ""}`}><T p="careers.paths">{p}</T></p>
                  ))}
                </div>
              </div>
              <div className="content-stretch flex flex-col gap-[8px] items-start justify-center relative shrink-0 w-[774px]">
                <p className={`font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[24px] text-[color:var(--crimson,#801)] tracking-[-0.72px] w-full`}>
                  <T p="careers.outcomesHeading">{c.careers.outcomesHeading}</T>
                </p>
                <div className="font-['Montserrat'] font-normal leading-[0] relative shrink-0 text-[18px] text-[color:var(--text,#333)] tracking-[-0.36px] w-full">
                  {c.careers.outcomes.map((o, i) => (
                    <p key={i} className={`leading-[1.5] ${i < c.careers.outcomes.length - 1 ? "mb-0" : ""}`}><T p="careers.outcomes">{o}</T></p>
                  ))}
                </div>
              </div>
            </div>
            {/* Job-data embed: the designer's placeholder screenshot, unchanged */}
            <div className="h-[701px] relative shrink-0 w-[354px]">
              <img alt="" className="absolute inset-0 max-w-none object-cover pointer-events-none size-full" src={imgIFrame} />
            </div>
          </div>
        </div>
        <Divider className="bg-[var(--white,white)] content-stretch flex flex-col items-start px-[64px] relative shrink-0 w-[1280px]" />

        <div data-section="faculty" className="bg-[var(--white,white)] content-stretch flex flex-col gap-[24px] items-start p-[64px] relative shrink-0 w-full">
          <div className="content-stretch flex flex-col gap-[40px] items-start relative shrink-0">
            <div className="content-stretch flex flex-col gap-[24px] items-start relative shrink-0 w-[1152px]">
              <div className="[word-break:break-word] content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
                <p className={`font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[32px] text-[color:var(--crimson,#801)] tracking-[-0.64px] w-full`}><T p="faculty.heading">{c.faculty.heading}</T></p>
                <p className="font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[18px] text-[color:var(--text,#333)] tracking-[-0.36px] w-full"><T p="faculty.description">{c.faculty.description}</T></p>
              </div>
            </div>
            <div className="content-stretch flex gap-[24px] items-start relative shrink-0 w-[1152px]">
              {c.faculty.cards.map((card, i) => (
                <div
                  key={i}
                  style={{ borderColor: ACCENT[card.color] }}
                  className={`border border-solid content-stretch flex flex-[1_0_0] flex-col gap-[24px] items-start min-w-px p-[24px] relative rounded-[10px] ${i < c.faculty.cards.length - 1 ? "self-stretch" : ""}`}
                >
                  {card.kind === "stat" ? (
                    <p style={{ color: ACCENT[card.color] }} className="[word-break:break-word] font-['Figtree'] font-medium leading-none relative shrink-0 text-[72px] tracking-[-1.44px] w-full"><T p={`faculty.cards.${i}.value`}>{card.value}</T></p>
                  ) : (
                    <card.icon size={72} strokeWidth={0.7} color={ACCENT[card.color]} className="shrink-0" />
                  )}
                  <div className="content-stretch flex flex-col gap-[8px] items-center justify-center relative shrink-0 w-full">
                    <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--text,#333)] tracking-[-0.16px] w-full"><T p={`faculty.cards.${i}.text`}>{card.text}</T></p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="content-stretch flex flex-col items-start relative rounded-[10px] shrink-0">
            <div className="content-stretch flex items-center relative shrink-0">
              <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.5] relative shrink-0 text-[18px] text-[color:var(--crimson,#801)] tracking-[-0.36px] whitespace-nowrap"><T p="faculty.link">{c.faculty.link}</T></p>
              <div className="relative shrink-0 size-[20px]">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight3} />
              </div>
            </div>
          </div>
        </div>

        <div className="bg-[#d9d9d9] content-stretch flex h-[500px] items-center justify-center relative shrink-0 w-[1280px]">
          <p className="[word-break:break-word] font-['Montserrat'] font-medium leading-none relative shrink-0 text-[#191919] text-[56px] tracking-[-2.8px] whitespace-nowrap">RFI Form</p>
        </div>
        <FooterDefault className="content-stretch flex flex-col isolate items-start relative shrink-0 w-full" />
      </div>
    </div>
    </HighlightCtx.Provider>
    </EditCtx.Provider>
  )
}
