# Вход через Inno-ID для Electron

Кнопка «Войти через Inno-ID» в вашем приложении: OAuth 2.0 и OpenID Connect,
код авторизации + PKCE. Человек входит в своём обычном браузере и возвращается в приложение.
Windows, macOS и Linux, Electron 28+.

## Установка

```sh
npm install github:Inno-Mart/oauth-electron#v0.1.0
```

Создайте в кабинете разработчика Inno-ID приложение вида «Мобильное или десктопное»
и добавьте адрес возврата `http://127.0.0.1/callback`. Порт указывать не нужно: SDK сам берёт свободный.
Секрета у такого приложения нет, регистрировать свою схему в системе не нужно.

## Вход

SDK работает в main-процессе. Это ES-модуль: в проекте на CommonJS подключите его через `await import()`.

```js
import { ipcMain } from 'electron'
import { InnoId } from '@inno-mart/oauth-electron'

const innoId = new InnoId({ clientId: 'my-app' })

ipcMain.handle('sign-in', async () => {
  const session = await innoId.signIn()
  // session.user.id — постоянный id человека, ещё есть name, email, picture.
  // Токены оставьте в main-процессе, окну отдайте только профиль.
  return session.user
})
```

`innoId.cancel()` прекращает ожидание, если человек передумал и вернулся в окно приложения.
Через 5 минут ожидание закончится само (`timeout`).

## Дальше

По умолчанию запрашиваются `openid`, `profile` и `email`. Другие права укажите в `scopes`
и включите у приложения: `phone` — телефон, `offline_access` — refresh-токен.

- `refresh(refreshToken)` — новые токены. Refresh-токен каждый раз меняется, сохраняйте новый.
- `userInfo(accessToken)` — свежий профиль.
- `revoke(refreshToken)` — выход из приложения: refresh-токен перестаёт работать.

SDK не хранит токены. Refresh-токен держите в защищённом хранилище: `safeStorage` из Electron.
На своём сервере проверяйте подпись ID-токена, например через
[oauth-go](https://github.com/Inno-Mart/oauth-go) или [oauth-php](https://github.com/Inno-Mart/oauth-php).

Код ошибки лежит в `code`: `cancelled` — человек закрыл окно, `network_error` — нет связи,
`access_denied` — отказ, `invalid_grant` — refresh-токен больше не действует, нужен новый вход.

## Лицензия

[MIT](LICENSE)
