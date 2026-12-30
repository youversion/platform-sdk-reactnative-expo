import { fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import { ThemeContext } from '../../../hooks/use-theme'
import { SDK_POPOVER_HOST_NAME } from '../../../lib/sdk-portal-hosts'
import { restoreViewMeasure, stubViewMeasure } from '../../../test-utils/stub-view-measure'
import { youVersionProviderWrapper } from '../../../test-utils/youversion-provider-wrapper'
import { getTokens } from '../../../theme/index'
import { sansFace } from '../../../theme/fonts'
import { Popover } from '../popover'
import { Text } from '../text'

const light = getTokens('light')
const dark = getTokens('dark')

function viewStyle(testID: string) {
  return StyleSheet.flatten(screen.getByTestId(testID).props.style)
}

function textStyle(text: string) {
  return StyleSheet.flatten(screen.getByText(text).props.style)
}

function touchEvent() {
  return {
    persist: () => {},
    nativeEvent: {
      changedTouches: [],
      identifier: 0,
      locationX: 0,
      locationY: 0,
      pageX: 0,
      pageY: 0,
      target: 0,
      timestamp: Date.now(),
      touches: [],
    },
    currentTarget: { measure: () => {} },
  }
}

function PopoverHarness() {
  return (
    <Popover>
      <Popover.Trigger testID="popover-trigger">
        <Text>Open filter</Text>
      </Popover.Trigger>
      <Popover.Content testID="popover-content">
        <Popover.Text>Filter options</Popover.Text>
        <Popover.Close testID="popover-close">
          <Text>Done</Text>
        </Popover.Close>
      </Popover.Content>
    </Popover>
  )
}

describe('Popover', () => {
  beforeEach(() => {
    stubViewMeasure()
  })

  afterEach(() => {
    restoreViewMeasure()
  })

  it('keeps content closed until the trigger is pressed', () => {
    render(<PopoverHarness />, { wrapper: youVersionProviderWrapper() })

    expect(screen.queryByText('Filter options')).toBeNull()
    expect(screen.queryByTestId('popover-content')).toBeNull()
  })

  it('opens token-styled content on trigger press and closes from Close', () => {
    render(<PopoverHarness />, { wrapper: youVersionProviderWrapper() })
    fireEvent.press(screen.getByRole('button', { name: 'Open filter' }))

    expect(screen.getByText('Filter options')).toBeTruthy()
    expect(viewStyle('popover-content')).toMatchObject({
      backgroundColor: light.popover,
      borderColor: light.border,
      borderWidth: 1,
      borderRadius: light.radius.surface,
      width: 288,
      padding: 16,
    })
    expect(textStyle('Filter options')).toMatchObject({
      color: light.popoverForeground,
      ...sansFace(light.fontFamily.sans, 500),
      ...light.typography.sm,
    })
    expect(
      screen.getByTestId('rn-primitives-portal', { includeHiddenElements: true }).props
        .accessibilityLabel,
    ).toBe(SDK_POPOVER_HOST_NAME)
    expect(screen.getByTestId(`portal-host-${SDK_POPOVER_HOST_NAME}`)).toBeTruthy()

    fireEvent.press(screen.getByText('Done'))

    expect(screen.queryByText('Filter options')).toBeNull()
  })

  it('fills Close with accent while pressed', () => {
    render(<PopoverHarness />, { wrapper: youVersionProviderWrapper() })
    fireEvent.press(screen.getByRole('button', { name: 'Open filter' }))

    fireEvent(screen.getByTestId('popover-close'), 'responderGrant', touchEvent())
    expect(viewStyle('popover-close')).toMatchObject({ backgroundColor: light.accent })
  })

  it('fills Close with the content theme accent, not the provider scheme', () => {
    expect(dark.accent).not.toBe(light.accent)
    render(
      <ThemeContext.Provider value="dark">
        <PopoverHarness />
      </ThemeContext.Provider>,
      { wrapper: youVersionProviderWrapper('light') },
    )
    fireEvent.press(screen.getByRole('button', { name: 'Open filter' }))

    fireEvent(screen.getByTestId('popover-close'), 'responderGrant', touchEvent())
    expect(viewStyle('popover-close')).toMatchObject({ backgroundColor: dark.accent })
  })

  it('paints content from the dark popover tokens', () => {
    render(<PopoverHarness />, { wrapper: youVersionProviderWrapper('dark') })
    fireEvent.press(screen.getByRole('button', { name: 'Open filter' }))

    expect(viewStyle('popover-content')).toMatchObject({
      backgroundColor: dark.popover,
      borderColor: dark.border,
    })
    expect(textStyle('Filter options')).toMatchObject({ color: dark.popoverForeground })
  })

  it('dismisses when the overlay is pressed', () => {
    render(<PopoverHarness />, { wrapper: youVersionProviderWrapper() })
    fireEvent.press(screen.getByRole('button', { name: 'Open filter' }))
    expect(screen.getByText('Filter options')).toBeTruthy()

    fireEvent.press(screen.getByTestId('popover-overlay', { includeHiddenElements: true }))

    expect(screen.queryByText('Filter options')).toBeNull()
  })

  it('throws when Popover.Text renders outside content', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => render(<Popover.Text>Orphan</Popover.Text>)).toThrow(/inside <Popover.Content>/)

    consoleError.mockRestore()
  })

  it('throws when Popover.Close renders outside content', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})

    expect(() =>
      render(
        <Popover.Close>
          <Text>Orphan</Text>
        </Popover.Close>,
      ),
    ).toThrow(/inside <Popover.Content>/)

    consoleError.mockRestore()
  })

  it('dims a disabled trigger and a caller opacity cannot win', () => {
    render(
      <Popover>
        <Popover.Trigger disabled style={{ opacity: 1 }} testID="popover-trigger">
          <Text>Open filter</Text>
        </Popover.Trigger>
        <Popover.Content>
          <Popover.Text>Filter options</Popover.Text>
        </Popover.Content>
      </Popover>,
      { wrapper: youVersionProviderWrapper() },
    )

    expect(viewStyle('popover-trigger')).toMatchObject({ opacity: 0.5 })
    fireEvent.press(screen.getByTestId('popover-trigger'))
    expect(screen.queryByText('Filter options')).toBeNull()
  })
})