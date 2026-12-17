# 使い方：python3 tools/build_catalog.py（catalog/ の3つのファイルを作り直す。データを集め直したら、この中の数値と在庫を書きかえる）
# ブランドのカタログ（catalog/*.json）を作る。データは各ブランドの公式オンラインストア（Shopify）から 2026-12-18 に集めたもの
# ・服だけ（靴・バッグ・小物・ベストは除く）、在庫のあるサイズだけ。全サイズ売り切れの商品は入れない
# ・同じ服の色違いは1つにまとめ、色ごとに在庫のあるサイズ・値段・商品ページ・画像を持つ
import json, pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent / 'catalog'
AT = '2026-12-18'
ORDER = ['S', 'M', 'L', 'XL', '1', '2', '3']

def table(cols, sizes, keep):
    head = 'サイズ\t' + '\t'.join(cols)
    rows = [f"{s}\t" + '\t'.join(fmt(v) for v in sizes[s]) for s in sorted(sizes, key=ORDER.index) if s in keep]
    return '\n'.join([head] + rows)

def fmt(v):
    return str(int(v)) if float(v).is_integer() else str(v)

def item(key, title, kind, cols, sizes, colors, shop, img):
    keep = set()
    out_colors = []
    for name, handle, price, image, avail in colors:
        avail = [s for s in avail if s in sizes]
        if not avail:
            continue
        keep |= set(avail)
        out_colors.append({'name': name, 'sizes': sorted(avail, key=ORDER.index), 'price': price,
                           'url': f'{shop}{handle}', 'image': f'{img}{image}'})
    assert keep, key
    return {'key': key, 'title': title, 'kind': kind, 'url': out_colors[0]['url'], 'price': out_colors[0]['price'],
            'colors': out_colors, 'text': table(cols, sizes, keep)}

# ---- JIEDA（https://jieda.jp/collections/shirts ・ /collections/downjackets） ----
JS, JI = 'https://jieda.jp/products/', 'https://cdn.shopify.com/s/files/1/0519/1778/3189/files/'
T4 = ['着丈', '肩幅', '身幅', '袖丈']
T3 = ['着丈', '身幅', '裄丈']
jieda = [
    ('hoodie-shirt', 'HOODIE SHIRT', 'shirt', T4, {'1': [77, 57, 61, 59.5], '2': [80, 59, 63, 60.5], '3': [82, 62, 65, 61.5]},
     [('BROWN', 'hoodie-shirt-1', 30800, 'image_7ac5340d-6fe4-478a-adce-edbfa7feb88f.jpg?v=1788411209', ['1', '2', '3']),
      ('DARK GREEN', 'hoodie-shirt', 30800, 'image_73e197aa-696d-4bf3-8df7-5abc0c9c2cb9.jpg?v=1788410619', ['2', '3'])]),
    ('engineered-shirt', 'ENGINEERED SHIRT', 'shirt', T3, {'1': [62, 60, 85], '2': [64, 62, 88]},
     [('STRIPE', 'engineered-shirt-1', 28600, '7B5A9407.jpg?v=1785748569', ['1', '2'])]),
    ('lambskin-collar-bomber-jacket', 'YANGI × JIEDA Lambskin Collar Bomber Jacket', 'jacket', T3, {'S': [58, 60, 85], 'M': [60, 62, 87], 'L': [62, 64, 89]},
     [('Gradient Green / Jet Black', 'lambskin-collar-bomber-jacket-1', 69300, '38268D62-C7D0-4FDC-909E-D07F91A4D343.jpg?v=1791440463', ['S', 'M', 'L'])]),
    ('3d-engineered-over-coat', '3D ENGINEERED OVER COAT', 'coat', T3, {'1': [111, 64, 85], '2': [113, 66, 88]},
     [('NEAR BLACK NAVY', '3d-engineered-over-coat-1', 99000, '7B5A9401.jpg?v=1790840262', ['1', '2']),
      ('GRAY', '3d-engineered-over-coat', 99000, '7B5A9399.jpg?v=1790840023', ['1', '2'])]),
    ('engineered-rigid-denim-jacket', 'ENGINEERED RIGID DENIM JACKET', 'jacket', T3, {'1': [62, 56, 88], '2': [64.5, 58, 91], '3': [66, 60, 92]},
     [('BLACK', 'engineered-rigid-denim-jacket-1', 44000, 'IMG_0052_e11d00c2-9756-4056-a942-8107314445fd.jpg?v=1790066659', ['1', '3']),
      ('INDIGO', 'engineered-rigid-denim-jacket', 44000, 'IMG_0046_2d7e838f-c37b-4cd1-8dbd-92e2b377b78c.jpg?v=1790066617', ['1', '3'])]),
    ('engineered-corduroy-jacket', 'ENGINEERED CORDUROY JACKET', 'jacket', T3, {'1': [60, 56, 85], '2': [62, 58, 87], '3': [64, 60, 89]},
     [('DARK GRAY', 'engineered-corduroy-jacket-1', 44000, 'IMG_0061.jpg?v=1790066695', ['1']),
      ('GRAY', 'engineered-corduroy-jacket', 44000, 'IMG_0058_5286c1d4-3a9f-4fa2-ad8b-cdd4f81c99f0.jpg?v=1790066719', ['1', '2'])]),
    ('draping-varsity-jacket', 'DRAPING VARSITY JACKET', 'jacket', T4, {'1': [60, 61, 57, 65], '2': [61.5, 62, 59, 66], '3': [62.5, 63, 60, 67]},
     [('GRAY', 'draping-varsity-jacket-3', 85800, 'image_d54a0a03-9261-4863-bc2c-c53a7ba3ca4e.jpg?v=1789445225', ['1', '2', '3']),
      ('BLACK', 'draping-varsity-jacket-2', 85800, 'image_5ec21ae0-0afc-4079-a25d-5f7e4c1e8bbd.jpg?v=1789445151', ['1', '2', '3'])]),
    ('draping-leather-jacket', 'DRAPING LEATHER JACKET', 'jacket', T4, {'1': [61, 53.5, 51.5, 60], '2': [63.5, 55, 52, 61.5], '3': [65, 57, 54.5, 63]},
     [('BLACK', 'draping-leather-jacket-1', 121000, 'JK02-4.jpg?v=1789708569', ['1', '2', '3'])]),
    ('nubuck-draping-leather-jacket', 'NUBUCK DRAPING LEATHER JACKET', 'jacket', T4, {'1': [61, 53.5, 51.5, 60], '2': [63.5, 55, 52, 61.5], '3': [65, 57, 54.5, 63]},
     [('BROWN', 'nubuck-draping-leather-jacket-1', 121000, 'JK02-0.jpg?v=1789708495', ['2', '3'])]),
    ('leather-collar-short-jacket', 'LEATHER COLLAR SHORT JACKET', 'jacket', T3, {'1': [59, 59, 86], '2': [61, 60, 87], '3': [63, 62, 90]},
     [('BROWN CHECK', 'leather-collar-short-jacket-1', 44000, 'image_6b85fdb3-ad3e-463b-81b4-8f9fab5f8afb.jpg?v=1788413951', ['2'])]),
    ('spyder-embroidery-jacket', 'SPYDER EMBROIDERY JACKET', 'jacket', T4, {'1': [60, 47, 57, 62], '2': [62, 49, 59, 64]},
     [('BLACK', 'spyder-embroidery-jacket-1', 58300, '7B5A8970.jpg?v=1787820627', ['1', '2']),
      ('WINE RED', 'spyder-embroidery-jacket', 58300, '7B5A8976.jpg?v=1787820808', ['1', '2'])]),
    ('engineered-tailored-jacket', 'ENGINEERED TAIROLED JACKET', 'jacket', T3, {'1': [64, 58, 82], '2': [66, 60, 85]},
     [('DARK GRAY', 'engineered-tairoled-jacket-4', 41800, '7B5A9384.jpg?v=1785751524', ['1', '2']),
      ('GRAY', 'engineered-tairoled-jacket-3', 41800, '7B5A9385.jpg?v=1785751208', ['1', '2']),
      ('BLACK STRIPE', 'engineered-tairoled-jacket', 46200, '7B5A7966.jpg?v=1785750358', ['2']),
      ('BROWN CHECK', 'engineered-tairoled-jacket-brown-check', 46200, '7B5A7973.jpg?v=1785750130', ['1', '2'])]),
    ('jieda-oar-engineered-denim-jacket', 'JIEDA×OAR ENGINEERED DENIM JACKET', 'jacket', T3, {'1': [64.5, 56, 88], '2': [65, 60, 90]},
     [('INDIGO', 'jieda-oar-enginered-denim-jacket', 55000, 'IMG_5714_4c2deceb-ca6b-446b-b381-4c87840ead3e.jpg?v=1772674416', ['1', '2'])]),
]

# ---- amomento（https://amomento.jp/collections/men） ----
# 寸法表の英語の部位名 → アプリの部位名。Chest は平置きの身幅。肩幅がなく袖が 75cm を超えるもの・CB Sleeve Length は首の後ろからの裄丈。
# パンツ：Waist・Hip は平置き、股下は Length（総丈）−Rise（股上）で計算。Bottom Hem はパンツの裾幅（トップスの裾回りは使わない）
AS, AI = 'https://amomento.jp/products/', 'https://cdn.shopify.com/s/files/1/0786/3805/5724/files/'
TOP4 = ['着丈', '肩幅', '身幅', '袖丈']
TOPY = ['着丈', '身幅', '裄丈']
TOPSY = ['着丈', '肩幅', '身幅', '裄丈']
PANTS = ['ウエスト(平置き)', 'ヒップ(平置き)', '股上', '股下', 'わたり幅', '裾幅']
def P(length, waist, rise, hip, thigh, hem):
    return [waist, hip, rise, round(length - rise, 1), thigh, hem]
amomento = [
    ('padded-shearling-parka', 'padded shearling parka', 'coat', TOP4, {'S': [92, 59.8, 66, 60.7], 'M': [94, 61, 68.5, 62.2], 'L': [96, 62.2, 71, 63.7]},
     [('khaki', 'padded-shearling-parka-khaki-men-26fw-2', 89100, 'AM26FWM08JPKH_M_1.jpg?v=1791873543', ['S', 'M', 'L']),
      ('black', 'padded-shearling-parka-black-men-26fw-2', 89100, 'AM26FWM08JPBK_M_1.jpg?v=1791873550', ['S', 'M', 'L'])]),
    ('mens-cashmere-crewneck-cardigan', "men's cashmere crewneck cardigan", 'knit', TOP4, {'M': [61, 47, 54, 63], 'L': [63, 49, 56, 65]},
     [('brown', 'mens-cashmere-crewneck-cardigan-brown-men-26fw-1', 77000, 'cca0fe38c734508ed76395ee5f052748.jpg?v=1790566358', ['L']),
      ('navy', 'mens-cashmere-crewneck-cardigan-navy-men-26fw-1', 77000, '7cf7324f0aa6b1243576db0b2a4e78dc.jpg?v=1790566397', ['M', 'L']),
      ('melange grey', 'mens-cashmere-crewneck-cardigan-melange-grey-men-26fw-1', 77000, '30a4dae233ecf497887351b3e6245f1c.jpg?v=1790566380', ['M', 'L'])]),
    ('corduroy-straight-pants', 'corduroy straight pants', 'pants', PANTS, {'S': P(107.2, 37.5, 30.7, 52.1, 33.5, 23.5), 'M': P(109.2, 40, 31.7, 54.6, 34.7, 26), 'L': P(111.2, 42.5, 32.7, 57.1, 35.9, 28.5)},
     [('khaki', 'corduroy-straight-pants-khaki-men-26fw-2', 36300, 'AM26FWM05PTKH_M_1.jpg?v=1791873801', ['L']),
      ('blue', 'corduroy-straight-pants-blue-men-26fw-2', 36300, 'AM26FWM05PTBL_M_1.jpg?v=1791873780', ['M', 'L'])]),
    ('mens-single-breasted-long-coat', "men's single breasted long coat", 'coat', TOP4, {'M': [130.2, 52.1, 62.8, 65.4], 'L': [132.2, 53.3, 65.3, 66.9]},
     [('black', 'mens-single-breasted-long-coat-black-men-26fw-2', 93500, 'AMCOPMM02CTBK_M_6.jpg?v=1791873226', ['L']),
      ('dark brown', 'mens-single-breasted-long-coat-dark-brown-men-26fw-2', 93500, 'AMCOPMM02CTBR_M_1.jpg?v=1791873211', ['L'])]),
    ('racoon-v-neck-knit', 'racoon v-neck knit', 'knit', TOPY, {'S': [64, 55, 71.5], 'M': [67.5, 59, 77], 'L': [69.5, 63, 79.5]},
     [('mint', 'racoon-v-neck-knit-mint-men', 39600, 'AMCOPMM01KNMN_M_1_fef96060-1a4d-40c5-ac0d-841bb90838b0.jpg?v=1787577932', ['S', 'M', 'L']),
      ('charcoal', 'racoon-v-neck-knit-charcoal-men', 39600, 'AMCOPMM01KNCH_P_1_ccb05051-2cca-45bc-9563-b2afb5f6faae.jpg?v=1787577903', ['S']),
      ('grey', 'racoon-v-neck-knit-grey-men', 39600, 'AMCOPMM01KNGY_M_1_2f1f79b9-0def-426a-ae08-3611615140f2.jpg?v=1787577918', ['S', 'L']),
      ('beige', 'racoon-v-neck-knit-beige-men', 39600, 'AMCOPMM01KNBE_M_1_2ac539e3-f1b0-4738-a0ee-08d3a8b439c6.jpg?v=1787577896', ['S', 'M', 'L'])]),
    ('wool-banding-pants', 'wool banding pants', 'pants', PANTS, {'M': P(106.6, 40.3, 34.2, 54, 36.2, 26.4), 'L': P(108.6, 42.8, 35.2, 56.5, 37.4, 28.9)},
     [('black', 'wool-banding-pants-black-men', 44000, 'AM26FWM08PTBK_P_1_b8e145d3-06c6-4257-b8d1-0ec427890620.jpg?v=1787578277', ['M', 'L']),
      ('brown', 'wool-banding-pants-brown-men', 44000, 'AM26FWM08PTBR_M_1_eb2a7307-9f1a-4080-833f-8a228a75be64.jpg?v=1787578267', ['L'])]),
    ('flower-jacquard-knit-top', 'flower jacquard knit top', 'knit', TOP4, {'M': [67, 53, 54, 64], 'L': [69, 55, 58, 66]},
     [('brown', 'flower-jacquard-knit-top-brown-men', 38500, 'AM26FWM10KNBR_M_1_38a288e1-bfe1-4719-9b15-4fa4cf4cb142.jpg?v=1787577986', ['L'])]),
    ('mens-colored-straight-fit-denim', "men's colored straight fit denim", 'pants', PANTS, {'M': P(109.2, 40, 32.7, 52.7, 31.7, 22.8), 'L': P(111.2, 42.5, 33.7, 55.2, 32.9, 25.3), 'XL': P(113.2, 45, 34.7, 57.7, 34.1, 27.8)},
     [('black', 'men-s-colored-straight-fit-denim-black-men', 38500, 'AMCOPMM03DNBK_M_1_158d8942-d52e-417f-9c20-945cd9da9354.jpg?v=1787578344', ['M', 'L', 'XL']),
      ('blue', 'men-s-colored-straight-fit-denim-blue-men-26pf', 38500, 'AMCOPMM03DNBL_M_1_f73bb007-805c-42e8-bfe2-8193d7dac2e0.jpg?v=1787578360', ['M', 'L', 'XL'])]),
    ('mens-raglan-coat', "men's raglan coat", 'coat', TOPY, {'M': [96.5, 64.1, 94], 'L': [98.5, 66.6, 96.2]},
     [('black', 'mens-raglan-coat-black-men-26fw-2', 97900, 'AMCOPMM01CTBK_M_1.jpg?v=1791873131', ['M', 'L']),
      ('brown', 'mens-raglan-coat-brown-men-26fw-2', 97900, 'AMCOPMM01CTBR_M_1.jpg?v=1791873161', ['M', 'L'])]),
    ('shetland-wool-v-neck-knit', 'shetland wool v-neck knit', 'knit', TOP4, {'M': [63.5, 50, 52.5, 62], 'L': [65.5, 52, 56.5, 64]},
     [('navy', 'shetland-wool-v-neck-knit-navy-men', 37400, 'AM26FWM01KNNY_M_1_6e7670a7-6d4f-4862-99ef-b29837e99981.jpg?v=1787577861', ['M', 'L']),
      ('charcoal', 'shetland-wool-v-neck-knit-charcoal-men', 37400, 'AM26FWM01KNCH_P_1_1097ed59-d5bb-43c8-9e62-319da67d1e10.jpg?v=1787577847', ['M', 'L'])]),
    ('mens-curved-long-pants', "men's curved long pants", 'pants', PANTS, {'M': P(108.6, 40.6, 32, 55.5, 38.1, 26), 'L': P(110.6, 43.1, 33, 58, 39.3, 28.5), 'XL': P(112.6, 45.6, 34, 60.5, 40.5, 31)},
     [('black', 'men-s-curved-long-pants-black-men', 36300, 'AM26FWM03PTBK_P_1_c7196500-aa61-4a5f-984d-f085e8230e03.jpg?v=1787578181', ['M', 'XL']),
      ('beige', 'men-s-curved-long-pants-beige-men', 36300, 'AM26FWM03PTBG_M_1_39f2ff8a-9019-456b-972a-c2da43d7a644.jpg?v=1787578174', ['M', 'L', 'XL'])]),
    ('tapered-wool-pants', 'tapered wool pants', 'pants', PANTS, {'M': P(106, 40.6, 34.3, 53.2, 35, 26), 'L': P(108, 43.1, 35.3, 55.7, 36.2, 28.5)},
     [('charcoal', 'tapered-wool-pants-charcoal-men', 49500, 'AM26FWM07PTCH_M_1_51203714-f776-4011-8955-e2b4fefd8a4d.jpg?v=1787578247', ['M', 'L']),
      ('brown', 'tapered-wool-pants-brown-men', 49500, 'AM26FWM07PTBR_M_1_395ae20f-a2ed-43b3-a4ef-dc042c7ac336.jpg?v=1787578231', ['M', 'L'])]),
    ('cotton-reversible-shearling-jumper', 'cotton reversible shearling jumper', 'jacket', TOPY, {'M': [66, 67.3, 92.1], 'L': [68, 69.8, 94.3]},
     [('black', 'cotton-reversible-shearling-jumper-black-men-26fw-2', 79200, 'AM26FWM01JPBK_M_1.jpg?v=1791873321', ['M', 'L']),
      ('brown', 'cotton-reversible-shearling-jumper-brown-men-26fw-2', 79200, 'AM26FWM01JPBR_M_1.jpg?v=1791873327', ['M', 'L'])]),
    ('cotton-banding-pants', 'cotton banding pants', 'pants', PANTS, {'M': P(104.2, 40.6, 38.1, 62.2, 41.3, 24.8), 'L': P(106.2, 43.1, 39.1, 64.7, 42.5, 27.3)},
     [('black', 'cotton-banding-pants-black-men-26fw-2', 36300, 'AM26FWM09PTBK_M_1.jpg?v=1791873820', ['M', 'L']),
      ('brown', 'cotton-banding-pants-brown-men-26fw-2', 36300, 'AM26FWM09PTBR_M_1.jpg?v=1791873868', ['M', 'L'])]),
    ('belted-mid-coat', 'belted mid coat', 'coat', TOPY, {'M': [79.4, 61, 94], 'L': [81.4, 63.5, 96.2]},
     [('khaki', 'belted-mid-coat-khaki-men-26fw-2', 97900, 'AM26FWM03CTKH_M_1.jpg?v=1791873227', ['M', 'L']),
      ('black', 'belted-mid-coat-black-men-26fw-2', 97900, 'AM26FWM03CTBK_M_1.jpg?v=1791873250', ['M', 'L'])]),
    ('cashmere-crewneck-knit', 'cashmere crewneck knit', 'knit', TOP4, {'M': [61, 47, 54, 63], 'L': [63, 49, 56, 65]},
     [('melange grey', 'cashmere-crewneck-knit-melange-grey-men-26fw-1', 61600, '77d362f241a57b38d6d5a47cdaa74804.jpg?v=1790566432', ['M', 'L']),
      ('red', 'cashmere-crewneck-knit-red-men-26fw-1', 61600, 'cca0fe38c734508ed76395ee5f052748_bb2b2af5-16b6-49b4-b402-5584f9362324.jpg?v=1790566448', ['M', 'L']),
      ('brown', 'cashmere-crewneck-knit-brown-men-26fw-1', 61600, 'fe27a425c64df8a37d465df4010a7a8f.jpg?v=1790566412', ['M', 'L'])]),
    ('cashmere-easy-crewneck-knit', 'cashmere easy crewneck knit', 'knit', TOP4, {'M': [68, 52, 57, 63], 'L': [70, 54, 59, 65]},
     [('ivory', 'cashmere-easy-crewneck-knit-ivory-men-26fw-1', 67100, '448f52f40ea15208de6c978691bb0f76.jpg?v=1790566515', ['M', 'L']),
      ('brown', 'cashmere-easy-crewneck-knit-brown-men-26fw-1', 67100, '03cf45b79819c4a5ba65a9d9031f7a30.jpg?v=1790566478', ['M', 'L'])]),
    ('mens-mohair-bulky-cardigan', "men's mohair bulky cardigan", 'knit', TOP4, {'M': [61, 48.5, 59, 60.5], 'L': [63, 50.5, 61, 62.5]},
     [('brown', 'mens-mohair-bulky-cardigan-brown-men-26fw-2', 66000, 'AM26FWM03CDBR_M_1.jpg?v=1791873718', ['M', 'L']),
      ('black', 'mens-mohair-bulky-cardigan-black-men-26fw-2', 66000, 'AM26FWM03CDBK_M_1.jpg?v=1791873740', ['M', 'L'])]),
    ('mens-two-tuck-wide-banding-pants', "men's two tuck wide banding pants", 'pants', PANTS, {'M': P(108.5, 38.7, 35.8, 54.6, 40.1, 31.7), 'L': P(110.5, 41.2, 36.8, 57.1, 41.3, 34.2), 'XL': P(112.5, 43.7, 37.8, 59.6, 42.5, 36.7)},
     [('khaki', 'men-s-two-tuck-wide-banding-pants-khaki-men', 35200, 'AM26FWM04PTKH_M_1_9b0d643f-8b1a-43c2-b28a-3f6afcf06e3c.jpg?v=1787578202', ['M']),
      ('black', 'men-s-two-tuck-wide-banding-pants-black-men', 35200, 'AM26FWM04PTBK_P_1_4ffd97af-cd6e-49c2-ae00-b78eefd43c22.jpg?v=1787578189', ['M', 'XL'])]),
    ('easy-wool-jumper', 'easy wool jumper', 'jacket', TOPY, {'S': [61.6, 54, 85.7], 'M': [63.5, 57.2, 90.5], 'L': [65.4, 60.4, 95.3]},
     [('brown', 'easy-wool-jumper-brown-men-26fw-2', 47300, 'AM26FWM12JPBR_M_1.jpg?v=1791873607', ['S', 'M', 'L']),
      ('navy', 'easy-wool-jumper-navy-men-26fw-2', 47300, 'AM26FWM12JPNY_M_1.jpg?v=1791873614', ['S', 'M', 'L'])]),
    ('easy-wool-pants', 'easy wool pants', 'pants', PANTS, {'S': P(102.2, 35.5, 35.5, 56.5, 36.8, 22.8), 'M': P(105.4, 38.4, 37.1, 58.4, 38.7, 24.8), 'L': P(107.4, 40.9, 38.1, 60.9, 39.9, 27.3)},
     [('brown', 'easy-wool-pants-brown-men-26fw-2', 44000, 'AM26FWM11PTBR_M_1.jpg?v=1791873880', ['S', 'M', 'L']),
      ('navy', 'easy-wool-pants-navy-men-26fw-2', 44000, 'AM26FWM11PTNY_P_1.jpg?v=1791873881', ['S', 'M', 'L'])]),
    ('stripe-zip-up-cardigan', 'stripe zip up cardigan', 'knit', TOP4, {'M': [63.5, 43, 50, 60.5], 'L': [65, 44.5, 50.5, 62]},
     [('brown', 'stripe-zip-up-cardigan-brown-men-26fw-2', 37400, 'AM26FWM02CDBR_M_1.jpg?v=1791873682', ['M', 'L'])]),
    ('cashmere-easy-half-sleeve-knit', 'cashmere easy half sleeve knit', 'knit', TOP4, {'M': [68, 53, 57, 23], 'L': [70, 55, 59, 25]},
     [('brown', 'cashmere-easy-half-sleeve-knit-brown-men-26fw-1', 57200, '1e5a5167908064899686857310462338.jpg?v=1790566528', ['M', 'L']),
      ('charcoal', 'cashmere-easy-half-sleeve-knit-charcoal-men-26fw-1', 57200, '72893ddfdf9c860d2dafc9dc7eac4995.jpg?v=1790566557', ['M', 'L']),
      ('ivory', 'cashmere-easy-half-sleeve-knit-ivory-men-26fw-1', 57200, '17cc1e03fcc80f5558548efacac0b95a.jpg?v=1790566579', ['M', 'L'])]),
    ('single-breasted-wool-jacket', 'single breasted wool jacket', 'jacket', TOP4, {'M': [70, 49, 56.5, 66], 'L': [72, 50.2, 59, 67.5]},
     [('brown', 'single-breasted-wool-jacket-brown-men', 67100, 'AM26FWM01JKBR_M_1.jpg?v=1787580176', ['M', 'L'])]),
    ('wool-oversized-jacket', 'wool oversized jacket', 'jacket', TOP4, {'M': [76, 51, 58.5, 63.5], 'L': [78, 52.2, 61, 65]},
     [('charcoal', 'wool-oversized-jacket-charcoal-men', 73700, 'AM26FWM03JKCH_M_1_d50737f3-7d2f-4684-a3b1-ea4bab6cec62.jpg?v=1787577760', ['M', 'L'])]),
    ('wool-banding-blouson', 'wool banding blouson', 'jacket', TOP4, {'S': [63.4, 57.2, 57.1, 58.2], 'M': [65.4, 58.4, 59.6, 59.7], 'L': [67.4, 59.6, 62.1, 61.2]},
     [('burgundy', 'wool-banding-blouson-burgundy-men', 57200, 'AM26FWM15JPUR_M_1_1a3fddae-2641-447d-91ae-57b5dff80751.jpg?v=1787577713', ['S', 'M', 'L'])]),
    ('cotton-nylon-shirring-coat', 'cotton nylon shirring coat', 'coat', TOPSY, {'S': [104, 58.1, 67.3, 87], 'M': [106, 59.3, 69.8, 89.5], 'L': [108, 60.5, 72.3, 92]},
     [('khaki', 'cotton-nylon-shirring-coat-khaki-men', 66000, 'AM26FWM01CTKH_M_1_c39d7810-c9b3-4920-815b-39c08c5fdb5a.jpg?v=1787577563', ['M'])]),
    ('lambskin-mid-jacket', 'lambskin mid jacket', 'jacket', TOP4, {'S': [72.6, 54, 58.5, 60.9], 'M': [74.6, 55.2, 61, 63.5], 'L': [76.6, 56.4, 63.5, 65.1]},
     [('brown', 'lambskin-mid-jacket-brown-men', 159500, 'AM26FWM04JKBR_M_1_ae6ba0d6-5807-4e1a-a1cf-a02f550d35b8.jpg?v=1787577781', ['L']),
      ('black', 'lambskin-mid-jacket-black-men', 159500, 'AM26FWM04JKBK_M_1_5d33d3dd-07f2-472e-8e40-0c5f949def8d.jpg?v=1787577798', ['S', 'M', 'L'])]),
    ('stripe-wool-straight-pants', 'stripe wool straight pants', 'pants', PANTS, {'M': P(107.5, 40.6, 32.5, 53.6, 36.5, 24.4), 'L': P(109.5, 43.1, 33.5, 56.1, 37.7, 26.9)},
     [('beige', 'stripe-wool-straight-pants-beige-men', 44000, 'AM26FWM06PTBG_M_1_aee9b3c8-aacb-4915-ae55-262a23cea654.jpg?v=1787578216', ['L'])]),
    ('floral-basic-shirt', 'floral basic shirt', 'shirt', TOP4, {'M': [69.8, 50.8, 59, 65.4], 'L': [71.8, 52, 61.5, 66.9]},
     [('grey', 'floral-basic-shirt-grey-men', 33000, 'AM26FWM02SHGY_M_1.jpg?v=1787580183', ['M', 'L'])]),
    ('padded-cotton-nylon-jumper', 'padded cotton nylon jumper', 'jacket', TOP4, {'S': [63.7, 62.9, 64.8, 63.9], 'M': [65.7, 64.1, 67.3, 65.4], 'L': [67.7, 65.3, 69.8, 66.9]},
     [('black', 'padded-cotton-nylon-jumper-black-men', 53900, 'AM26FWM07JPBK_M_1_bbe6f55b-35a9-42ed-b98a-d4e603dca242.jpg?v=1787577650', ['L']),
      ('ecru', 'padded-cotton-nylon-jumper-ecru-men', 53900, 'AM26FWM07JPER_M_1_b93b532f-7abc-4817-af51-f8a45f14e5da.jpg?v=1787577662', ['S', 'M', 'L'])]),
    ('ribbed-velvet-knit-top', 'ribbed velvet knit top', 'knit', TOP4, {'M': [66, 44.5, 48, 63], 'L': [68, 46.5, 52, 65]},
     [('charcoal', 'ribbed-velvet-knit-top-charcoal-men', 35200, 'AM26FWM08KNCH_P_1_ef8db7fc-1af6-4493-ab77-7a1c1632683b.jpg?v=1787577885', ['M', 'L']),
      ('beige', 'ribbed-velvet-knit-top-beige-men', 35200, 'AM26FWM08KNBG_M_1_40777bc7-5bdd-47d7-9fbd-c287a10590cc.jpg?v=1787577876', ['M', 'L'])]),
    ('velvet-oversized-jacket', 'velvet oversized jacket', 'jacket', TOP4, {'M': [75.7, 50.5, 58.5, 63], 'L': [77.7, 51.7, 61, 64.5]},
     [('khaki', 'velvet-oversized-jacket-khaki-men', 73700, 'AM26FWM02JKKH_M_1_4e940d44-846c-4e6f-8ecc-c491c3149515.jpg?v=1787577743', ['M', 'L'])]),
    ('cupro-ribbed-pullover', 'cupro ribbed pullover', 'tshirt', TOP4, {'M': [61.6, 52.1, 62.5, 61.9], 'L': [63.6, 53.3, 65, 63.4]},
     [('khaki', 'cupro-ribbed-pullover-khaki-men', 33000, 'AM26FWM01TOKH_M_1_77c73820-f3be-4445-a7f5-e42426fd5e23.jpg?v=1787578118', ['M', 'L']),
      ('grey', 'cupro-ribbed-pullover-grey-men', 33000, 'AM26FWM01TOGY_P_1_30605405-f914-4ca2-a8e1-15c10ec66b10.jpg?v=1787578106', ['M', 'L'])]),
    ('cupro-shirt', 'cupro shirt', 'shirt', TOP4, {'S': [72.4, 48.2, 57.2, 53.3], 'M': [76.8, 50.8, 60.3, 66], 'L': [78.8, 52, 62.8, 67.5]},
     [('charcoal', 'cupro-shirt-charcoal-men', 36300, 'AM26FWM03SHCH_M_1_45572a89-7f81-4afa-b151-26d8139ce7e9.jpg?v=1787578043', ['S', 'M', 'L']),
      ('khaki', 'cupro-shirt-khaki-men', 36300, 'AM26FWM03SHKH_M_1_4de0c771-9288-4831-98a2-e941887ca6fe.jpg?v=1787578059', ['M', 'L'])]),
    ('cupro-banding-pants', 'cupro banding pants', 'pants', PANTS, {'S': P(104.1, 34.3, 28.5, 51.4, 33.3, 25.3), 'M': P(106.7, 38.1, 32.4, 57.8, 35.5, 28.8), 'L': P(108.7, 40.6, 33.4, 60.3, 36.7, 31.3)},
     [('grey', 'cupro-banding-pants-grey-men', 36300, 'AM26FWM10PTGY_P_1_41e5e7ae-7771-42a9-b89b-a5264c8ba5e1.jpg?v=1787578296', ['M', 'L']),
      ('charcoal', 'cupro-banding-pants-charcoal-men', 36300, 'AM26FWM10PTCH_M_1_b09d9b37-b29a-4391-b80c-335a03cd727d.jpg?v=1787578288', ['S', 'M', 'L'])]),
    ('rounded-sleeve-cardigan', 'rounded sleeve cardigan', 'knit', TOPY, {'M': [64, 59, 76], 'L': [66, 63, 78.5]},
     [('charcoal', 'rounded-sleeve-cardigan-charcoal-men', 47300, 'AMCOPMM02CDCH_M_1.jpg?v=1787580849', ['M', 'L']),
      ('black', 'rounded-sleeve-cardigan-black-men', 47300, 'AMCOPMM02CDBK_M_1.jpg?v=1787580844', ['M', 'L'])]),
    ('synthetic-leather-blouson', 'synthetic leather blouson', 'jacket', TOP4, {'S': [63.1, 58.8, 62.3, 61.3], 'M': [65.1, 60, 64.8, 62.8], 'L': [67.1, 61.2, 67.3, 64.3]},
     [('black', 'synthetic-leather-blouson-black-men', 61600, 'AMCOPMM02JPBK_M_1_dcb2f99a-57f0-4b37-9de9-b0d3acf9d833.jpg?v=1787577693', ['S', 'M', 'L'])]),
    ('stripe-button-up-cardigan', 'stripe button up cardigan', 'knit', TOP4, {'M': [61, 47.5, 48, 62], 'L': [63, 49.5, 52, 64]},
     [('charcoal', 'stripe-button-up-cardigan-charcoal-men', 36300, 'AMCOPMM01CDCH_P_1_276adf81-7b95-423c-9f8d-e7b5c8579067.jpg?v=1787577822', ['M', 'L']),
      ('brown', 'stripe-button-up-cardigan-brown-men', 36300, 'AMCOPMM01CDBR_M_1_5b3d343c-a3e0-4794-90eb-ac90d75b21f2.jpg?v=1787577815', ['L'])]),
    ('ribbed-silky-blouson', 'ribbed silky blouson', 'jacket', TOPY, {'M': [60, 60, 94], 'L': [62, 62.5, 96.5]},
     [('black', 'ribbed-silky-blouson-black-men', 67100, 'AM26FWM06JPBK_P_1_5ac56f80-bc50-43ed-9fde-859a82650654.jpg?v=1787577616', ['M', 'L']),
      ('khaki', 'ribbed-silky-blouson-khaki-men', 67100, 'AM26FWM06JPKH_M_1_e24e59c4-9567-494a-bf00-85c0e99e34d4.jpg?v=1787577636', ['M', 'L'])]),
    ('henley-neck-long-sleeve', 'henley neck long sleeve', 'tshirt', TOP4, {'M': [65, 51.1, 52, 66], 'L': [67, 52.3, 54.5, 67.5]},
     [('ivory', 'henley-neck-long-sleeve-ivory-men', 19800, 'AM26FWM01TLIV_M_1_db3fc524-02e4-4c1a-a8a8-27554f99675c.jpg?v=1787578131', ['M', 'L']),
      ('charcoal', 'henley-neck-long-sleeve-charcoal-men', 19800, 'AM26FWM01TLCH_P_1_120ffe86-117c-438e-bf76-9862c02708f2.jpg?v=1787578140', ['M', 'L'])]),
    ('neck-shirring-shirt', 'neck shirring shirt', 'shirt', TOP4, {'S': [74.2, 52.5, 62.6, 57.8], 'M': [76.2, 53.7, 65.1, 59.3], 'L': [78.2, 54.9, 67.6, 60.8]},
     [('black', 'neck-shirring-shirt-black-men', 30800, 'AM26FWM05SHBK_M_1_f3836b9f-d335-4bf5-986c-ffbc6a9a488b.jpg?v=1787578086', ['S', 'M']),
      ('white', 'neck-shirring-shirt-white-men', 30800, 'AM26FWM05SHWH_M_1_b9d82284-29ff-4582-ab52-e8bec2a23252.jpg?v=1787578098', ['S', 'M', 'L'])]),
    ('cotton-curved-jumper', 'cotton curved jumper', 'jacket', TOP4, {'M': [62.9, 52.4, 59.7, 66], 'L': [64.9, 53.6, 62.2, 67.5]},
     [('black', 'cotton-curved-jumper-black-men', 49500, 'AM26FWM04JPBK_M_1_824f933e-9f7e-497d-822e-c8b6ae200b62.jpg?v=1787577575', ['M', 'L'])]),
    ('shetland-wool-rollneck-sweater', 'shetland wool rollneck sweater', 'knit', TOP4, {'M': [67, 51, 57, 62.5], 'L': [69, 53, 61, 64.5]},
     [('grey', 'shetland-wool-rollneck-sweater-grey-men', 38500, 'AM26FWM06KNGY_M_1_541a4c4b-e5d6-4b87-aa96-dbfeb6ecf318.jpg?v=1787578005', ['M', 'L']),
      ('brown', 'shetland-wool-rollneck-sweater-brown-men', 38500, 'AM26FWM06KNBR_P_1_5ec3e3bc-f3c0-4679-a40b-42f75c5d91f7.jpg?v=1787577994', ['M', 'L'])]),
    ('drawstring-wide-fatigue-pants', 'drawstring wide fatigue pants', 'pants', PANTS, {'M': P(109.7, 39.4, 36.2, 65, 45.1, 31.8), 'L': P(111.7, 41.9, 37.2, 67.5, 46.3, 34.3), 'XL': P(113.7, 44.4, 38.2, 70, 47.5, 36.8)},
     [('khaki', 'drawstring-wide-fatigue-pants-khaki-men', 36300, 'AMCOPMM01PTKH_M_1_ecb75692-0981-4a26-b5de-185488d8445d.jpg?v=1787578332', ['L', 'XL']),
      ('black', 'drawstring-wide-fatigue-pants-black-men', 36300, 'AMCOPMM01PTBK_P_1_0338d872-2d7c-4166-b2ba-12b48ef244a4.jpg?v=1787578306', ['M', 'L', 'XL']),
      ('ecru', 'drawstring-wide-fatigue-pants-ecru-men', 36300, 'AMCOPMM01PTER_M_1_366061af-43f8-4317-9178-0bd105b96cc0.jpg?v=1787578318', ['M', 'L', 'XL'])]),
    ('cotton-silk-pocket-shirt', 'cotton silk pocket shirt', 'shirt', TOP4, {'M': [69.8, 49.5, 58.3, 64.7], 'L': [71.8, 50.7, 60.8, 66.2]},
     [('ivory', 'cotton-silk-pocket-shirt-ivory-men', 33000, 'AMCOPMM01SHIV_P_1_fc102e2d-63ec-4d5c-b475-7820e26b8025.jpg?v=1787578066', ['M', 'L']),
      ('navy', 'cotton-silk-pocket-shirt-navy-men', 33000, 'AMCOPMM01SHNY_P_1_38a134f0-2705-4a63-be6b-4193b999c91a.jpg?v=1787578074', ['M'])]),
    ('lambskin-leather-blouson', 'lambskin leather blouson', 'jacket', TOP4, {'S': [67.8, 49.6, 54, 63.2], 'M': [69.8, 50.8, 56.5, 64.7], 'L': [71.8, 52, 59, 66.2]},
     [('brown', 'lambskin-leather-blouson-brown-men', 187000, 'AMCOPMM01JPBR_M_1_e2015e7a-5e28-4fac-90c4-279a1a09b942.jpg?v=1787577680', ['S', 'M', 'L'])]),
    ('racoon-hoodie-knit', 'racoon hoodie knit', 'hoodie', TOPY, {'S': [60.5, 54.5, 72], 'M': [65.5, 59.5, 78], 'L': [67.5, 63.5, 80.5]},
     [('brown', 'racoon-hoodie-knit-brown-men', 47300, 'AMCOPMM02KNBR_P_1_01bd1f92-5414-4ba5-b8d8-d586d98def83.jpg?v=1787577950', ['S', 'M', 'L']),
      ('beige', 'racoon-hoodie-knit-beige-men', 47300, 'AMCOPMM02KNBG_P_1_51f2aef6-ed39-44c2-a87b-d5268e10607d.jpg?v=1787577941', ['S', 'M', 'L']),
      ('grey', 'racoon-hoodie-knit-grey-men', 47300, 'AMCOPMM02KNGY_P_1_f8a07aaf-a713-4f11-b09d-6db812b8cdfc.jpg?v=1787577971', ['S', 'M', 'L']),
      ('charcoal', 'racoon-hoodie-knit-charcoal-men', 47300, 'AMCOPMM02KNCH_M_1_e87837c8-4c52-4108-b96b-782302f1b8d8.jpg?v=1787577962', ['S', 'M', 'L'])]),
    ('goose-down-reversible-jumper', 'goose down reversible jumper', 'jacket', TOPY, {'S': [59, 60.4, 91.8], 'M': [61, 62.9, 94], 'L': [63, 65.4, 96.2]},
     [('grey', 'goose-down-reversible-jumper-grey-men-26fw-2', 89100, 'AM26FWM02JPGY_M_1.jpg?v=1791873333', ['S', 'M', 'L']),
      ('black', 'goose-down-reversible-jumper-black-men-26fw-2', 89100, 'AM26FWM02JPBK_M_1.jpg?v=1791873346', ['S', 'M', 'L'])]),
    ('mid-down-puffer', 'mid down puffer', 'jacket', TOP4, {'S': [69.1, 64.2, 64.8, 62.6], 'M': [71.1, 65.4, 67.3, 64.1], 'L': [73.1, 66.6, 69.8, 65.6]},
     [('blue', 'mid-down-puffer-blue-men-26fw-2', 89100, 'AM26FWM03JPBL_M_1.jpg?v=1791873469', ['S', 'M', 'L'])]),
    ('synthetic-leather-mid-puffer', 'synthetic leather mid puffer', 'jacket', TOP4, {'S': [69.1, 64.2, 64.8, 62.6], 'M': [71.1, 65.4, 67.3, 64.1], 'L': [73.1, 66.6, 69.8, 65.6]},
     [('black', 'synthetic-leather-mid-puffer-black-men-26fw-2', 97900, 'AM26FWM14JPBK_M_1.jpg?v=1791873484', ['S', 'M', 'L'])]),
    ('lambskin-shearling-jumper', 'lambskin shearling jumper', 'jacket', TOP4, {'S': [63.4, 58.5, 61, 58.8], 'M': [65.4, 59.7, 63.5, 60.3], 'L': [67.3, 61, 66, 61.9]},
     [('khaki', 'lambskin-shearling-jumper-khaki-men-26fw-2', 334400, 'AM26FWM13JPKH_M_1.jpg?v=1791873660', ['S', 'M'])]),
]

def build(cid, brand, scope, source, rows, shop, img, note):
    items = [item(*r, shop, img) for r in rows]
    keys = [i['key'] for i in items]
    assert len(keys) == len(set(keys)), cid
    cat = {'app': 'pitari-catalog', 'version': 1, 'id': cid, 'brand': brand, 'scope': scope, 'source': source,
           'collectedAt': AT, 'note': note, 'items': items}
    (OUT / f'{cid}.json').write_text(json.dumps(cat, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    return {'id': cid, 'brand': brand, 'scope': scope, 'count': len(items), 'colors': sum(len(i['colors']) for i in items), 'collectedAt': AT}

idx = [
    build('jieda', 'JIEDA', 'シャツ・ジャケット', 'https://jieda.jp/collections/shirts ・ https://jieda.jp/collections/downjackets', jieda, JS, JI,
          '公式オンラインストアの商品説明にある平置きの寸法（SIZE 1 (着丈…cm …)）。在庫のあるサイズだけ。'),
    build('amomento', 'amomento', 'メンズの服', 'https://amomento.jp/collections/men', amomento, AS, AI,
          '公式オンラインストアの商品ページの寸法表（cm）。Chest は平置きの身幅、CB Sleeve Length と肩幅のない 75cm 超の袖は裄丈、Waist・Hip は平置き、股下は総丈−股上で計算。服だけ（靴・バッグ・小物・ベストは除く）、在庫のあるサイズだけ。'),
]
(OUT / 'index.json').write_text(json.dumps({'app': 'pitari-catalog-index', 'version': 1, 'catalogs': idx}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
for c in idx:
    print(c['id'], c['count'], 'designs', c['colors'], 'colors')
