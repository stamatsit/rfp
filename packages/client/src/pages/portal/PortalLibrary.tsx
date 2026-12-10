/**
 * My Photos: the client's stored images. Scoped server-side to the client
 * in the session; nothing here can reach another organization's files.
 */
import { usePortalOutlet } from "./PortalShell"
import { LibraryView } from "./LibraryView"

export function PortalLibrary() {
  const { openInToolkit, library, clientPresets } = usePortalOutlet()
  return (
    <LibraryView
      library={library}
      presets={clientPresets?.presets ?? []}
      title="My Photos"
      subtitle="Images saved for your organization. Only your team and Stamats can see them. Originals are always kept."
      onOpen={openInToolkit}
    />
  )
}
