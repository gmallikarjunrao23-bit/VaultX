"""CSV Lens • run python insights.py data.csv > report.md"""
import csv, collections, decimal, sys
decimal.getcontext().traps[decimal.InvalidOperation] = True
with open(sys.argv[1],encoding='utf-8-sig',newline='') as source:
    reader = csv.DictReader(source)
    fields = reader.fieldnames or []
    counts = {k:collections.Counter() for k in fields}
    total = 0
    for row in reader:
        total += 1
        for k in fields:
            counts[k][(row[k] or '').strip()] += 1
print('# CSV Lens\n',total,'rows,',len(fields),'columns')
for key, counter in counts.items():
    print('\n##', key)
    print('- Missing:',counter.pop('',0))
    print('- Distinct values:',len(counter))
    if not counter: continue
    print('- Most frequent:',counter.most_common(1)[0])
    try:
        nums=[(decimal.Decimal(n),freq) for n,freq in counter.items()]
        if all(n.is_finite() for n,_ in nums):
            print('- Mean:',sum(n*f for n,f in nums)/sum(counter.values()))
            print('- Range:',min(nums)[0], 'to', max(nums)[0])
    except decimal.DecimalException:
        pass
