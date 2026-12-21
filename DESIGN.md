# VaultX · Telegram storefront

The three-row keyboard keeps Files, Movies, Library, Credits, Sell and More within reach. Reviewers also see Admin. More contains the daily claim, invitations, submissions and help. Store controls stay on the admin reply keyboard. Old keyboards still route to the same actions.

Files shows one listing at a time, with the full name in the caption. Customers can page, search, browse a short index, or open Details before spending credits. Purchases move to Library. The account's saved movies are also accessible there. A movie's original poster takes precedence over brand artwork.

## Typography and image safety

The three artwork sheets contain twelve original product renders. The image build places them on 1080 × 436 graphite cards with ivory DM Serif Display and gold Space Grotesk. Both fonts come with their open font licenses in fonts/. Each title is measured after rasterization, then fitted to a safe area. The Docker build tests center cropping at 510 × 198, 360 × 160 and 320 × 150. These are geometry tests, not device screenshots.

Cards use Telegram photos. Telegram controls its own button font, color and size. Inline browsing edits the current message. Long captions fall back to text. New reply keyboards require new messages.

## References

- [Telegram Desktop media rendering](https://github.com/telegramdesktop/tdesktop/blob/dev/Telegram/SourceFiles/history/view/media/history_view_gif.cpp) accounts for crop, autoplay and centered controls.
- [aiogram keyboard options](https://github.com/aiogram/aiogram/blob/dev-3.x/aiogram/types/reply_keyboard_markup.py) describe resizing and persistent keyboards.
- [python-telegram-bot nested menus](https://github.com/python-telegram-bot/python-telegram-bot/blob/master/examples/nestedconversationbot.py) illustrate editing a message for navigation.
- [Telegram keyboard buttons](https://core.telegram.org/bots/api#keyboardbutton) and [inline controls](https://core.telegram.org/bots/api#inlinekeyboardbutton)
- [DM Serif Display](https://github.com/google/fonts/tree/main/ofl/dmserifdisplay) and [Space Grotesk](https://github.com/google/fonts/tree/main/ofl/spacegrotesk)
