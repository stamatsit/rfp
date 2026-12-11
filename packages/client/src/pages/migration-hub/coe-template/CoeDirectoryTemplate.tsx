/**
 * Coe College "Directory Detail" page template, generated from the Figma file
 * "Coe-Website" (6rzblHKPITyv01vhYO7Dlb, frame 1:2070) and kept at its design
 * values: 1280px wide, Montserrat / Figtree, Figma's own assets.
 *
 * The shared parts (white logo, footer, divider, nav links) are copied verbatim from
 * CoeDegreeTemplate.tsx, which does not export them.
 *
 * Deviations from Figma, all deliberate:
 * - The Font Awesome 7 Duotone chevron in the alert bar (paid font) is a lucide icon at the same size and colour.
 * - The banner's diagonal stripe fill (a pattern fill the Figma export omits) is a generated
 *   10px tile measured from Figma's own render.
 * - Section headings and how many there are come from the person's content; the template's
 *   bullet block carries Education where the sample shows Selected Publications.
 * - WATCH VIDEO INTERVIEW only shows for people who have a video.
 */
import { ChevronRight } from "lucide-react"
import type { DirectoryContent, DirectorySection } from "./directoryContent"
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
import imgVector13 from "./assets/directory/logo13.svg"
import imgVector14 from "./assets/directory/logo14.svg"
import imgVector15 from "./assets/directory/logo15.svg"
import imgVector16 from "./assets/directory/logo16.svg"
import imgVector17 from "./assets/directory/logo17.svg"
import imgVector18 from "./assets/directory/logo18.svg"
import imgVector19 from "./assets/directory/logo19.svg"
import imgVector20 from "./assets/directory/logo20.svg"
import imgVector21 from "./assets/directory/logo21.svg"
import imgVector22 from "./assets/directory/logo22.svg"
import imgVector23 from "./assets/directory/logo23.svg"
import imgVector24 from "./assets/directory/logo24.svg"
import imgVector25 from "./assets/directory/logo25.svg"
import imgVector26 from "./assets/directory/logo26.svg"
import imgVector27 from "./assets/directory/logo27.svg"
import imgVector28 from "./assets/directory/logo28.svg"
import imgVector29 from "./assets/directory/logo29.svg"
import imgVector30 from "./assets/directory/logo30.svg"
import imgVector31 from "./assets/directory/logo31.svg"
import imgVector32 from "./assets/directory/logo32.svg"
import imgMail2 from "./assets/directory/mail.svg"
import imgPhone1 from "./assets/directory/phone.svg"
import imgIcon from "./assets/directory/play.svg"
import imgHouse from "./assets/directory/house.svg"
import imgChevronRight from "./assets/directory/chevron-right.svg"
import bannerStripes from "./assets/directory/banner-stripes.png"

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


// ── Directory Detail only (classes copied from the Figma frame 1:2070) ───────

/** The "Color" variant of the Figma Logo component (node 1:190). */
function LogoColor({ className }: { className?: string }) {
  return (
    <div className={className}>
      <div className="-translate-x-1/2 absolute aspect-[284/39] bottom-0 left-1/2 overflow-clip top-[2.5%]">
        <div className="absolute contents inset-[0_1.6%_0_0]">
          <div className="absolute contents inset-[12.63%_1.6%_12.18%_16.35%]">
            <div className="absolute inset-[12.63%_74.78%_12.2%_16.35%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector13} />
            </div>
            <div className="absolute inset-[31.47%_65.98%_12.52%_26.03%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector14} />
            </div>
            <div className="absolute inset-[32.83%_59.37%_13.86%_34.75%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector15} />
            </div>
            <div className="absolute inset-[12.64%_46.53%_12.18%_44.6%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector16} />
            </div>
            <div className="absolute inset-[31.47%_37.7%_12.52%_54.32%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector17} />
            </div>
            <div className="absolute inset-[32.83%_30.78%_13.65%_63.42%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector18} />
            </div>
            <div className="absolute inset-[32.83%_24.14%_13.65%_70.06%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector19} />
            </div>
            <div className="absolute inset-[32.83%_17.46%_13.86%_76.66%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector20} />
            </div>
            <div className="absolute inset-[31.47%_8.39%_12.54%_83.84%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector21} />
            </div>
            <div className="absolute inset-[32.83%_1.6%_13.86%_92.52%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector22} />
            </div>
          </div>
          <div className="absolute contents inset-[0_86.7%_0_0]">
            <div className="absolute inset-[3.42%_86.7%_0_0]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector23} />
            </div>
            <div className="absolute inset-[8.94%_88.38%_21.86%_1.68%]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector24} />
            </div>
            <div className="absolute inset-[0_86.7%_98.18%_0]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector25} />
            </div>
            <div className="absolute contents inset-[83.89%_92.07%_9.15%_5.37%]">
              <div className="absolute inset-[84.13%_94.18%_9.21%_5.37%]">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector26} />
              </div>
              <div className="absolute inset-[83.95%_93.41%_9.15%_5.99%]">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector27} />
              </div>
              <div className="absolute inset-[87.71%_93.56%_9.52%_6.14%]">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector28} />
              </div>
              <div className="absolute inset-[84.3%_93.56%_13.14%_6.16%]">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector29} />
              </div>
              <div className="absolute inset-[83.89%_92.68%_9.15%_6.76%]">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector30} />
              </div>
              <div className="absolute inset-[84.13%_92.07%_9.21%_7.47%]">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector31} />
              </div>
            </div>
          </div>
        </div>
        <div className="absolute inset-[82.86%_0_8.05%_98.73%]">
          <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgVector32} />
        </div>
      </div>
    </div>
  )
}

function Alert({ text }: { text: string }) {
  return (
    <div className="bg-[var(--light-gray,#dcddde)] content-stretch flex items-center px-[64px] py-[8px] relative shrink-0 w-[1280px] z-[6]">
      <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[0] relative shrink-0 text-[0px] text-[color:var(--crimson,#801)] tracking-[-0.54px] whitespace-nowrap">
        <span className="font-['Montserrat'] font-normal leading-[1.5] text-[18px] tracking-[-0.36px]">{text}</span>
        <span className="font-['Montserrat'] font-medium leading-none text-[18px]">{` `}</span>
        <ChevronRight size={14} strokeWidth={2.75} className="inline-block align-[-1px]" />
      </p>
    </div>
  )
}

function MainNav() {
  return (
    <div className="bg-gradient-to-b content-stretch flex from-[#ffffffcc] from-[39.779%] items-end justify-between pb-[64px] pt-[24px] px-[64px] relative shrink-0 to-[#ffffff00] w-[1280px]">
      <a className="block cursor-pointer h-[65px] overflow-clip relative shrink-0 w-[258px]">
        <LogoColor className="absolute aspect-[679.53/95.96] left-0 overflow-clip right-0 top-[16px]" />
      </a>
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
            <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.6] relative shrink-0 text-[18px] text-[color:var(--white,white)] tracking-[1.26px] whitespace-nowrap">
              WHAT CAN I STUDY?
            </p>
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
  )
}

const BODY = "font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[18px] text-[color:var(--text,#333)] tracking-[-0.36px] w-full"

function Section({ s }: { s: DirectorySection }) {
  return (
    <div className="[word-break:break-word] content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
      <p className="font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[32px] text-[color:var(--crimson,#801)] tracking-[-0.64px] w-[1152px]">
        {s.heading}
      </p>
      {s.body && <p className={BODY}>{s.body}</p>}
      {s.bullets?.map((b) => (
        <div key={b} className="content-stretch flex items-start leading-[1.5] relative shrink-0 text-[18px] tracking-[-0.36px] w-full">
          <p className="font-['Montserrat'] font-semibold relative shrink-0 text-[color:var(--gold,#d3902f)] w-[32px]">•</p>
          <p className="flex-[1_0_0] font-['Montserrat'] font-normal min-w-px relative text-[color:var(--text,#333)]">{b}</p>
        </div>
      ))}
    </div>
  )
}

export function CoeDirectoryTemplate({ content: c }: { content: DirectoryContent }) {
  const link =
    "[text-underline-position:from-font] [word-break:break-word] decoration-from-font decoration-solid font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--crimson,#801)] tracking-[-0.16px] underline whitespace-nowrap"
  return (
    <div className="bg-white relative w-[1280px]">
      <div className="content-stretch flex flex-col isolate items-start relative w-[1280px]">
        <Alert text="Celebrate the class of 2026. Graduation Weekend Info" />

        {/* Pathways Banner: white fade over the diagonal stripe fill */}
        <div
          className="content-stretch flex flex-col items-start relative shrink-0 w-[1280px] z-[5]"
          style={{
            backgroundImage: `linear-gradient(to top, rgba(255,255,255,0) 75.596%, #fff 100%), url(${bannerStripes})`,
            backgroundRepeat: "no-repeat, repeat",
            backgroundSize: "100% 100%, 10px 10px",
          }}
        >
          <MainNav />
          <div className="content-stretch flex gap-[40px] items-center pb-[64px] px-[64px] relative shrink-0 w-[1280px]">
            <div className="h-[332px] relative rounded-[10px] shadow-[0px_4px_30px_0px_#00000040] shrink-0 w-[258px]">
              <div className="absolute inset-0 overflow-hidden pointer-events-none rounded-[10px]">
                <img alt={c.photoAlt} className="absolute inset-0 max-w-none size-full object-cover object-top" src={c.photo} />
              </div>
            </div>
            <div className="content-stretch flex flex-[1_0_0] flex-col gap-[24px] items-start min-w-px relative">
              <div className="[word-break:break-word] content-stretch flex flex-col gap-[24px] items-start relative shrink-0 w-full">
                <div className="content-stretch flex flex-col font-['Montserrat'] font-semibold gap-[8px] items-center justify-center relative shrink-0 w-full">
                  <p className="leading-[1.2] relative shrink-0 text-[14px] text-[color:var(--text,#333)] tracking-[2.1px] uppercase w-full">{c.kind}</p>
                  <p className="leading-none relative shrink-0 text-[56px] text-[color:var(--crimson,#801)] tracking-[-1.12px] w-full">{c.name}</p>
                </div>
                <div className="content-stretch flex flex-col items-start leading-[1.5] relative shrink-0 text-[18px] text-[color:var(--text,#333)] tracking-[-0.36px]">
                  <p className="font-['Montserrat'] font-semibold relative shrink-0 w-[854px]">{c.department}</p>
                  <p className="font-['Montserrat'] font-normal relative shrink-0 w-[854px]">{c.title}</p>
                </div>
              </div>
              <div className="content-stretch flex gap-[24px] items-center relative shrink-0 w-[854px]">
                <a className="content-stretch flex gap-[8px] items-center relative shrink-0" href={`mailto:${c.email}`}>
                  <div className="relative shrink-0 size-[16px]">
                    <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgMail2} />
                  </div>
                  <span className={link}>Email</span>
                </a>
                <a className="content-stretch flex gap-[8px] items-center relative shrink-0" href={`tel:${c.phone}`}>
                  <div className="relative shrink-0 size-[16px]">
                    <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPhone1} />
                  </div>
                  <span className={link}>{c.phone}</span>
                </a>
              </div>
              {c.videoUrl && (
                <a
                  href={c.videoUrl}
                  className="bg-[var(--crimson,#801)] content-stretch flex gap-[10px] items-center justify-center px-[32px] py-[16px] relative rounded-[10px] shrink-0"
                >
                  <div className="relative shrink-0 size-[16px]">
                    <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgIcon} />
                  </div>
                  <p className="[word-break:break-word] font-['Montserrat'] font-semibold leading-[1.2] relative shrink-0 text-[16px] text-[color:var(--white,white)] tracking-[1.12px] uppercase whitespace-nowrap">
                    WATCH VIDEO INTERVIEW
                  </p>
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Breadcrumb */}
        <div className="content-stretch flex items-center justify-between pt-[24px] px-[64px] relative shrink-0 w-[1280px] z-[4]">
          <div className="content-stretch flex gap-[8px] items-center relative shrink-0">
            <div className="relative shrink-0 size-[20px]">
              <img alt="Home" className="absolute block inset-0 max-w-none size-full" src={imgHouse} />
            </div>
            <div className="relative shrink-0 size-[16px]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight} />
            </div>
            <p className={link}>...</p>
            <div className="relative shrink-0 size-[16px]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight} />
            </div>
            <p className={link}>Faculty/Staff Directory</p>
            <div className="relative shrink-0 size-[16px]">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgChevronRight} />
            </div>
            <p className="[word-break:break-word] font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--text,#333)] tracking-[-0.16px] whitespace-nowrap">
              {c.name}
            </p>
          </div>
        </div>

        {/* WYSIWYG */}
        <div className="content-stretch flex flex-col gap-[40px] items-start p-[64px] relative shrink-0 w-[1280px] z-[3]">
          <div className="[word-break:break-word] content-stretch flex flex-col gap-[8px] items-start relative shrink-0 w-full">
            <p className="font-['Montserrat'] font-semibold leading-[1.1] relative shrink-0 text-[46px] text-[color:var(--crimson,#801)] tracking-[-1.38px] w-full">
              About
            </p>
            <p className="font-['Montserrat'] font-normal leading-[1.5] relative shrink-0 text-[28px] text-[color:var(--text,#333)] tracking-[-0.56px] w-full">
              {c.aboutLead}
            </p>
            {c.aboutBody && <p className={BODY}>{c.aboutBody}</p>}
          </div>
          {c.sections.map((s) => (
            <Section key={s.heading} s={s} />
          ))}
        </div>

        <Divider className="bg-[var(--white,white)] content-stretch flex flex-col items-start px-[64px] relative shrink-0 w-[1280px] z-[2]" />
        <FooterDefault className="content-stretch flex flex-col isolate items-start relative shrink-0 w-full z-[1]" />
      </div>
    </div>
  )
}
