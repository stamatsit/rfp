import { useEffect } from "react"

/**
 * Stamats staff signed into the main app go to the client list. A full page
 * load, not a router Navigate: the staff AuthContext skips its session check on
 * /portal pages, so an in-app hop would arrive looking signed out.
 */
export function StaffRedirect() {
  useEffect(() => { window.location.replace("/portal-admin") }, [])
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-[#C41230] border-t-transparent rounded-full animate-spin" />
    </div>
  )
}
