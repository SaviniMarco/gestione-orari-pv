import json,sys,os
src=open('tests/test_presidi95.py').read().split('# 1) file per Colab')[0]
exec(src)
d=json.load(open('/tmp/p_eq.json'))
nm,val=sys.argv[1],sys.argv[2]
for g in d['gruppi_presidio']:
    if g['nome']==nm: g['modalita_v95']=val
o=run(d,40); s=o['diagnostics']['post_solve_groups']['summary_by_group']['CALZATURE']; print(nm,val,o['solver_status'],s['actual_media'])
