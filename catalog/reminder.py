"""TinyTimer. Set BOT_TOKEN, then run with Python 3.10+. Private chats only."""
import os, sqlite3, json, time, urllib.request, urllib.parse

db = sqlite3.connect('timers.db')
db.execute('CREATE TABLE IF NOT EXISTS timers(id INTEGER PRIMARY KEY, chat INTEGER, due INTEGER, note TEXT)')
db.execute('CREATE TABLE IF NOT EXISTS cursor(n INTEGER)')
def api(method, **kwargs):
    with urllib.request.urlopen('https://api.telegram.org/bot'+os.environ['BOT_TOKEN']+'/'+method,
        urllib.parse.urlencode(kwargs).encode(), timeout=15) as res:
        return json.load(res)['result']
while True:
    try:
        offset = db.execute('SELECT n FROM cursor').fetchone()
        for update in api('getUpdates',offset=offset[0] if offset else 0,timeout=3):
            msg = update.get('message',{})
            if msg.get('chat',{}).get('type')=='private':
                chat = msg['chat']['id']
                fields = msg.get('text','').split(maxsplit=2)
                reply = 'Try /remind 15 Drink water (minutes from now)'
                if len(fields)==3 and fields[0]=='/remind' and fields[1].isascii() and fields[1].isdecimal() and 0<int(fields[1])<=525600:
                    db.execute('INSERT OR IGNORE INTO timers VALUES (?,?,?,?)',(update['update_id'],chat,time.time()+60*int(fields[1]),fields[2][:3000]))
                    reply='Reminder saved'
                api('sendMessage',chat_id=chat,text=reply)
            db.execute('DELETE FROM cursor')
            db.execute('INSERT INTO cursor VALUES (?)',(update['update_id']+1,))
            db.commit()
        for key, chat, _, note in db.execute('SELECT * FROM timers WHERE due<=?',(time.time(),)).fetchall():
            api('sendMessage',chat_id=chat,text=note)
            db.execute('DELETE FROM timers WHERE id=?',(key,))
            db.commit()
    except OSError:
        db.rollback()
        time.sleep(5)
