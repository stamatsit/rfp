import { describe, it, expect } from "vitest"
import { captureFileName, uniqueFileName, MAX_CAPTURE_NAME } from "./captureFileName"

describe("captureFileName", () => {
  it("names a page after its path, desktop and mobile side by side", () => {
    expect(captureFileName("https://www.nmc.edu/financial-aid/payment-options/", "desktop"))
      .toBe("nmc.edu_financial-aid_payment-options_desktop.png")
    expect(captureFileName("https://www.nmc.edu/financial-aid/payment-options/", "mobile"))
      .toBe("nmc.edu_financial-aid_payment-options_mobile.png")
  })

  it("calls the root the home page, with or without a slash", () => {
    expect(captureFileName("https://www.nmc.edu/", "desktop")).toBe("nmc.edu_home_desktop.png")
    expect(captureFileName("https://www.nmc.edu", "mobile")).toBe("nmc.edu_home_mobile.png")
  })

  it("treats a trailing slash and none the same", () => {
    expect(captureFileName("https://nmc.edu/about", "desktop"))
      .toBe(captureFileName("https://nmc.edu/about/", "desktop"))
  })

  it("leaves out the query string and hash", () => {
    expect(captureFileName("https://nmc.edu/news/?page=2&utm_source=x#top", "desktop"))
      .toBe("nmc.edu_news_desktop.png")
  })

  it("keeps deep paths readable and safe for any file system", () => {
    expect(captureFileName("https://nmc.edu/Academics/Programs/Nursing%20RN/index.html", "desktop"))
      .toBe("nmc.edu_academics_programs_nursing-rn_index_desktop.png")
  })

  it("caps a very long path but keeps the viewport at the end", () => {
    const long = "https://nmc.edu/" + Array.from({ length: 40 }, (_, i) => `section-${i}`).join("/")
    const name = captureFileName(long, "mobile")
    expect(name.length).toBeLessThanOrEqual(MAX_CAPTURE_NAME)
    expect(name.endsWith("_mobile.png")).toBe(true)
    expect(name.startsWith("nmc.edu_section-0_")).toBe(true)
  })

  it("still gives a usable name for a URL it cannot read", () => {
    expect(captureFileName("not a url", "desktop")).toBe("page_desktop.png")
  })
})

describe("uniqueFileName", () => {
  it("keeps a name nobody has used", () => {
    expect(uniqueFileName("a_desktop.png", new Set())).toBe("a_desktop.png")
  })

  it("numbers repeats before the extension", () => {
    const taken = new Set<string>()
    expect(uniqueFileName("a_desktop.png", taken)).toBe("a_desktop.png")
    expect(uniqueFileName("a_desktop.png", taken)).toBe("a_desktop-2.png")
    expect(uniqueFileName("a_desktop.png", taken)).toBe("a_desktop-3.png")
  })

  it("compares names the way Windows and macOS do, ignoring case", () => {
    const taken = new Set<string>()
    uniqueFileName("About.png", taken)
    expect(uniqueFileName("about.png", taken)).toBe("about-2.png")
  })
})
