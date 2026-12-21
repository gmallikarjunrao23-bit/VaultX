# VaultX in Telegram

The main menu and admin tools use Telegram’s persistent reply keyboard. Green indicates a primary action, blue opens a section, and red cancels or removes. Telegram controls the exact button colors, fonts and motion playback. All controls remain usable with autoplay off.

## Artwork

The four panels of artwork.png are original renders for home, movies, credits and files. The build composes these stills with separately projected rotating crystals. The other ten scenes use geometric models. Each four-second loop includes a static first frame for clients or transports without animation. Only encoded assets ship in the bot container.

## Navigation

- Movies open on the latest visible poster. All titles jumps to the corresponding six-title page. Watch stays available from My Movies for past purchases.
- Files show format, size when available, license, price and balance before confirmation. Prev and Next follow store order.
- Inline navigation edits the current message when possible. Long captions fall back to text. A new reply keyboard needs a fresh message. Receipts and file deliveries stay separate.
- Run the Docker build to validate all fourteen videos and exercise the Telegram transport without contacting real customers.

## Implementation references

- [Telegram Bot API](https://core.telegram.org/bots/api#editmessagemedia) and [aiogram](https://github.com/aiogram/aiogram/blob/dev-3.x/aiogram/methods/edit_message_media.py) for media replacement
- [aiogram-dialog](https://github.com/Tishka17/aiogram_dialog/blob/develop/src/aiogram_dialog/manager/message_manager.py) for choosing between caption, text and media updates
- [python-telegram-bot](https://github.com/python-telegram-bot/python-telegram-bot/blob/master/examples/inlinekeyboard2.py) for callback acknowledgement and navigation
- [grammY](https://grammy.dev/plugins/menu) for dealing with outdated menus
- [python-telegram-bot-pagination](https://github.com/ksinn/python-telegram-bot-pagination) for pagination patterns
