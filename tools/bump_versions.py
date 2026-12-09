"""Set the ?v= cache-busting versions in index.html to each asset's content hash (run before every commit)."""
import hashlib, re, os
from pathlib import Path
from audit_city_access import check_before_publish
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
check_before_publish(Path.cwd())
s = open('index.html').read()
for f in ['css/app.css', 'css/shapes.css', 'js/trains.js', 'js/app.js', 'js/rr-info.js']:
    s = re.sub(re.escape(f) + r'\?v=[0-9a-f]+', f + '?v=' + hashlib.md5(open(f, 'rb').read()).hexdigest()[:8], s)
open('index.html', 'w').write(s)
