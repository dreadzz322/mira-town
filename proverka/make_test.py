"""Делает тестовую копию игры с автопроверкой (зона Claude).

Запуск:  python proverka/make_test.py mira-town-v3.1.html
Результат: proverka/test.html — откройте его в браузере (двойным щелчком), проверка пройдёт сама,
в конце появится панель с результатом. Звук в тестовой копии выключен. Исходный файл игры не меняется.
"""
import json, re, sys, pathlib

here = pathlib.Path(__file__).resolve().parent
game = pathlib.Path(sys.argv[1]).resolve()
html = game.read_text(encoding='utf-8')

# отпечатки записей: по ним в журнале видно, какая запись прозвучала
fp = {}
m = re.search(r'const sources = (\{.*?\});', html)
if m:
    for key, data in re.findall(r'"([^"]+)": "data:audio/[a-z]+;base64,([^"]+)"', m.group(1)):
        fp[data[200:260]] = key

harness = (
    "<script>/* ТЕСТОВАЯ ОБВЯЗКА: звук выключен, всё, что игра хотела сказать, пишется в журнал */"
    "(()=>{const fp=" + json.dumps(fp) + ";window._log=[];window._errors=[];"
    "addEventListener('error',e=>window._errors.push(String(e.message||e)));"
    "const ce=console.error;console.error=(...a)=>{window._errors.push(a.join(' '));ce.apply(console,a)};"
    "HTMLMediaElement.prototype.play=function(){const s=String(this.src),i=s.indexOf(',');window._log.push('audio:'+(fp[s.slice(i+201,i+261)]||'?'));"
    "const el=this;setTimeout(()=>el.dispatchEvent(new Event('ended')),5);return Promise.resolve()};"
    "HTMLMediaElement.prototype.pause=function(){};"
    "Object.defineProperty(HTMLMediaElement.prototype,'paused',{get(){return true}});"
    "Object.defineProperty(HTMLMediaElement.prototype,'ended',{get(){return true}});"
    "try{speechSynthesis.speak=u=>window._log.push('tts: '+u.text);speechSynthesis.cancel=()=>{}}catch(e){}})();</script>"
)
runner = "<script>" + (here / 'selftest.js').read_text(encoding='utf-8') + "</script>"

assert html.count('<head>') == 1 and html.count('</body>') == 1
out = html.replace('<head>', '<head>' + harness, 1).replace('</body>', runner + '</body>', 1)
(here / 'test.html').write_text(out, encoding='utf-8')
print('готово:', here / 'test.html')
