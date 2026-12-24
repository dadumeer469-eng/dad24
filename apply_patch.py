import pathlib, sys
patch = pathlib.Path('dadu-fix-2026-12-24.patch').read_text().splitlines()
files = {}
cur = None
hunks = []
hunk = None
for line in patch:
    if line.startswith('diff --git '):
        if hunk: hunks.append((cur, hunk))
        hunk = None
    elif line.startswith('+++ b/'):
        cur = line[6:].strip()
    elif line.startswith('@@'):
        if hunk: hunks.append((cur, hunk))
        hunk = []
    elif hunk is not None:
        if line.startswith('\\'):
            continue
        hunk.append(line)
if hunk: hunks.append((cur, hunk))
print('hunks', len(hunks))
for path, h in hunks:
    old = []
    new = []
    for line in h:
        if line == '':
            old.append(''); new.append('')
        elif line[0] == ' ':
            old.append(line[1:]); new.append(line[1:])
        elif line[0] == '-':
            old.append(line[1:])
        elif line[0] == '+':
            new.append(line[1:])
        else:
            print('BAD LINE', path, repr(line)); sys.exit(1)
    if path not in files:
        files[path] = pathlib.Path(path).read_text()
    o = '\n'.join(old)
    n = '\n'.join(new)
    cnt = files[path].count(o)
    print(path, 'match count', cnt, 'old lines', len(old), 'new lines', len(new))
    if cnt != 1:
        print('FAILED hunk for', path)
        print('---OLD---'); print(o[:2000])
        sys.exit(1)
    files[path] = files[path].replace(o, n, 1)
for path, content in files.items():
    pathlib.Path(path).write_text(content)
    print('wrote', path)
