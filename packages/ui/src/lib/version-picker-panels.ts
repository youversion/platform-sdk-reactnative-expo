export type VersionPickerPanel = 'versions' | 'languages'

export type VersionPickerPanelEvent = 'open-language' | 'close-language' | 'sheet-opened'

export function nextPanel(
  _panel: VersionPickerPanel,
  event: VersionPickerPanelEvent,
): VersionPickerPanel {
  if (event === 'open-language') {
    return 'languages'
  }
  return 'versions'
}
