# Chat Pro (SnakeChat Pro)

Чат для [littlebigsnake.com](https://littlebigsnake.com/): комнаты, ответы на сообщения, эмодзи, картинки, перевод, темы, тосты и горячие клавиши.

**Текущая версия: 3.5**

---

## Установка

1. Установите расширение **Tampermonkey** ([Chrome](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo), [Firefox](https://addons.mozilla.org/firefox/addon/tampermonkey/), [Edge](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd)).
2. Нажмите ссылку — Tampermonkey сам предложит установить скрипт:

   ### 👉 [**Установить Chat Pro 3.5**](https://raw.githubusercontent.com/mynoplay-hue/lbschat/main/ChatPro.user.js)
3. Зайдите в игру и нажмите **Home**.

### Ссылки для скачивания

| Что | Ссылка |
|---|---|
| **Основная (GitHub)** | https://raw.githubusercontent.com/mynoplay-hue/lbschat/main/ChatPro.user.js |
| **Зеркало (если GitHub недоступен)** | https://cdn.jsdelivr.net/gh/mynoplay-hue/lbschat@main/ChatPro.user.js |
| Страница релизов | https://github.com/mynoplay-hue/lbschat/releases |

Любую из ссылок можно отправить другу — Tampermonkey предложит установку автоматически.
Чтобы просто сохранить файл: правый клик по ссылке → «Сохранить как…».

---

## Обновления

Скрипт обновляется сам: Tampermonkey проверяет `@updateURL` и предлагает новую версию
(по умолчанию — раз в сутки; вручную: иконка Tampermonkey → «Проверить обновления скриптов»).
Если GitHub у вас недоступен, скачивание идёт с зеркала jsDelivr (`@downloadURL`).

Дополнительно сам чат раз в ~20 минут сверяется с [`control.json`](control.json) и, если вышла
новая версия, показывает уведомление со ссылкой на скачивание.

---

## Отключение скрипта для всех

Файл [`control.json`](control.json) читается при каждом запуске игры:

```json
{
  "enabled": true,          // false — чат не запускается ни у кого
  "latestVersion": "2.9",   // версия, о которой уведомлять
  "minVersion": "2.9",      // версии ниже — блокируются с просьбой обновиться
  "blockedVersions": [],    // конкретные версии, которые отключить
  "message": "",            // текст, который увидят игроки
  "updated": "2026-12-06"
}
```

* Изменили `enabled` на `false` → у всех новых запусков чат не появится, а у уже играющих
  он выключится при следующей проверке (не позднее ~20 минут) или после перезагрузки страницы.
* Вернуть: `enabled: true`. Игрокам ничего переустанавливать не нужно.
* Если `control.json` недоступен (нет сети, GitHub заблокирован) — **чат продолжает работать**.
  Это сделано специально, чтобы игроки не оставались без чата из-за сетевых сбоев.

---

## Как отключить чат у себя

* Временно: иконка Tampermonkey → выключить переключатель у «Chat Pro»
  (игра останется без чата, настройки сохранятся).
* Полностью: Tampermonkey → «Chat Pro» → «Удалить».
* Сбросить настройки чата (ник, тема, положение окна): очистить в консоли браузера
  всё, что начинается с `chatPro`, `chatTheme`, `chatPosition`, `chatSize`.

## Важно

* Исходный код закрыт: в этом репозитории лежит только собранный (минифицированный) файл.
  Читать и изменять его вручную не нужно и не рекомендуется — обновления придут автоматически.
* Права: см. [LICENSE](LICENSE). Распространение и перепубликация без разрешения автора запрещены.
* Скрипт не связан с разработчиками игры. Использование сторонних скриптов — на ваш риск.

---

## Авторы

**DonAnton & Manyasha**
