import { useYVAuth } from '@youversion/platform-react-native-expo-core'
import type { ReactNode } from 'react'
import { Trans } from 'react-i18next'
import { StyleSheet } from 'react-native'
import { Button, Text } from '../components/ui/index'
import { ThemeContext, useTokens } from '../hooks/index'
import { useSdkTranslation } from '../i18n/use-sdk-translation'
import { sansFace } from '../theme/fonts'
import { BibleAppLogo } from '../components/bible-app-logo'
import { logSdkError } from '../lib/sdk-log'
import { useSignOutGuard } from '../reader/use-sign-out-guard'

export type YouVersionAuthButtonProps = {
  /** Forces the light or dark token scheme. Defaults to light. */
  background?: 'light' | 'dark'
  mode?: 'auto' | 'signIn' | 'signOut'
  /** Override the button label. When omitted the SDK uses localized default strings. */
  text?: string
}

type AuthButtonI18nKey = 'signInWithYouVersion' | 'signOutOfYouVersion'

type AuthButtonLabelProps = {
  i18nKey: AuthButtonI18nKey
  text?: string
}

function AuthButtonLabel({ i18nKey, text }: AuthButtonLabelProps): ReactNode {
  const { i18n } = useSdkTranslation()
  const tokens = useTokens()

  if (text) {
    return text
  }

  return (
    <Trans
      i18n={i18n}
      i18nKey={i18nKey}
      components={{
        bold: (
          <Text
            style={{
              ...tokens.typography.sm,
              ...sansFace(tokens.fontFamily.sans, 700),
            }}
          />
        ),
      }}
    />
  )
}

type AuthButtonSurfaceProps = {
  i18nKey: AuthButtonI18nKey
  text?: string
  onPress: () => void
}

function AuthButtonSurface({ i18nKey, text, onPress }: AuthButtonSurfaceProps): ReactNode {
  const tokens = useTokens()

  return (
    <Button
      variant="outline"
      style={[
        styles.button,
        {
          backgroundColor: tokens.background,
          borderColor: tokens.border,
        },
      ]}
      onPress={onPress}
    >
      <BibleAppLogo size={24} />
      <Button.Text numberOfLines={2}>
        <AuthButtonLabel i18nKey={i18nKey} text={text} />
      </Button.Text>
    </Button>
  )
}

export function YouVersionAuthButton({
  background = 'light',
  mode = 'auto',
  text,
}: YouVersionAuthButtonProps): ReactNode {
  const auth = useYVAuth()
  const { isAuthenticated, signIn } = auth
  const guardedSignOut = useSignOutGuard(auth)

  const isSignOut = mode === 'signOut' || (mode === 'auto' && isAuthenticated)
  const i18nKey = isSignOut ? 'signOutOfYouVersion' : 'signInWithYouVersion'

  const authFunction = async () => {
    try {
      if (isSignOut) {
        await guardedSignOut?.()
      } else {
        await signIn()
      }
    } catch (error) {
      logSdkError('Auth button action failed', error)
    }
  }

  return (
    <ThemeContext.Provider value={background}>
      <AuthButtonSurface
        i18nKey={i18nKey}
        text={text}
        onPress={() => {
          void authFunction()
        }}
      />
    </ThemeContext.Provider>
  )
}

const styles = StyleSheet.create({
  button: {
    height: 'auto',
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 8,
  },
})
