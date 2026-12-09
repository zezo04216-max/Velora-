#!/usr/bin/env python3
"""Combined plans «الشاملة»: one account that unlocks 2 or 3 provider tracks (halls / photographers / services).
PLACEHOLDER prices: the owner edits them from the admin panel (Subscriptions > plans).
Needs a Google access token in /tmp/.at. Run: python3 scripts/seed_combo.py"""
import urllib.request
P = 'velora-6f788'; T = open('/tmp/.at').read().strip()
import json
H = {'Authorization': 'Bearer ' + T, 'x-goog-user-project': P, 'Content-Type': 'application/json'}
BASE = f'https://firestore.googleapis.com/v1/projects/{P}/databases/(default)/documents/subscriptionPlans/'
def enc(v):
    if isinstance(v, bool): return {'booleanValue': v}
    if isinstance(v, int): return {'integerValue': str(v)}
    if isinstance(v, str): return {'stringValue': v}
    if isinstance(v, list): return {'arrayValue': {'values': [enc(x) for x in v]}}
NOTE = 'سنويًا بسعر 10 شهور (وفّر شهرين)'
TIERS = {
 'starter': dict(name='البداية', en='BASIC', frame='فضي', price=(599, 799), order=(31, 41), hl=False,
   lim='قاعة واحدة بمعرض حتى 30 صورة · مصور واحد بمعرض حتى 40 صورة و3 ألبومات · إعلان خدمة واحد'),
 'royal': dict(name='النمو الملكي', en='GROWTH', frame='ذهبي', price=(1299, 1699), order=(32, 42), hl=True,
   lim='حتى 3 قاعات بمعرض 60 صورة · مصور بمعرض 80 صورة و10 ألبومات · حتى 3 إعلانات خدمات'),
 'platinum': dict(name='الشريك البلاتيني', en='PLATINUM', frame='أحمر', price=(2599, 3399), order=(33, 43), hl=False,
   lim='حتى 10 قاعات بمعرض 120 صورة · حتى 5 مصورين بمعرض 150 صورة و50 ألبومًا · حتى 10 إعلانات خدمات'),
}
def feats(t, n):
    d = TIERS[t]
    f = [
      'حساب واحد يجمع %s معًا بدل حسابات منفصلة' % ('نوعين من أنواعك (قاعات · مصورين · خدمات) تختارهما' if n == 2 else 'الأنواع الثلاثة: القاعات والمصورين والخدمات'),
      'الحدود في كل نوع: ' + d['lim'],
      'ملف معتمد وشارة «معتمد» في كل نوع مشترك فيه',
      'استقبال طلبات الحجز مع تقويم يمنع تعارض التواريخ',
      'إشعارات على الحساب عند كل طلب حجز',
      'ترتيب الإعلانات حسب الباقة في كل قائمة' + (' وأولوية أعلى للنمو والبلاتيني' if t != 'starter' else ''),
    ]
    if t == 'royal': f.append('تقرير حجوزات شهري على حسابك')
    if t == 'platinum': f += ['تقارير حجوزات أسبوعية وشهرية على حسابك', 'بانر الشريك البلاتيني في الصفحة الرئيسية', 'دعم فني مباشر وأولوية في الرد']
    if t == 'starter': f += ['إدارة كل إعلاناتك من نفس الحساب']
    if t == 'royal': f += ['ظهور مميز في الصفحة الرئيسية', 'إدارة كل إعلاناتك من نفس الحساب']
    f.append('إطار %s بعلامة النوع وكلمة %s على كل إعلان' % (d['frame'], d['en']))
    return f
def plan(n, t):
    d = TIERS[t]; m = d['price'][n - 2]
    return dict(id=f'plan-combo{n}-{t}', audience='provider',
        targetRolesAr='نوعان من أنواع مقدمي الخدمات بحساب واحد' if n == 2 else 'القاعات والمصورين والخدمات بحساب واحد',
        nameAr=('الشاملة المزدوجة · ' if n == 2 else 'الشاملة الكاملة · ') + d['name'],
        taglineAr=('اجمع نوعين في حساب واحد.' if n == 2 else 'اجمع القاعات والمصورين والخدمات في حساب واحد.'),
        monthlyPriceEgp=m, quarterlyPriceEgp=round(m * 2.7), annualPriceEgp=m * 10, billingNoteAr=NOTE,
        features=feats(t, n), highlighted=d['hl'], active=True, sortOrder=d['order'][n - 2])
for n in (2, 3):
    for t in TIERS:
        p = plan(n, t)
        body = {'fields': {k: enc(v) for k, v in p.items()}}
        r = urllib.request.Request(BASE + p['id'], json.dumps(body).encode(), H, method='PATCH')
        print(p['id'], urllib.request.urlopen(r).status)
