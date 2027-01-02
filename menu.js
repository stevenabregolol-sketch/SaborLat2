/* Sabor Latino menu — one file shared by the POS, the online store and the server.
   Prices are in cents. Pulled from saborlatinout.square.site on Dec 15, 2026.
   Edit here to change the menu; the server re-prices every order from this file. */
(function (root) {
  const SPECIAL = 100; // specialty pupusa flavors cost $1 more than revuelta
  const flav = (up) => [
    ['Revuelta / Mix', 0], ['Beans + Cheese', up], ['Cheese', up], ['Loroco', up], ['Ayote', up],
    ['Jalapeños', up], ['Chicken Revuelta', up], ['Chicken', up], ['Pork + Cheese', up]
  ];

  // Glass bottles as a paid swap in combo drinks ('g' marks a glass bottle for the screens).
  const GLASS_UP = 250;
  const glassPop = ['Jarritos Mango', 'Jarritos Tamarind', 'Jarritos Pineapple', 'Jarritos Mandarin', 'Jarritos Mexican Cola', 'Mundet Apple', 'Sangria'].map(n => [n, GLASS_UP, 'g']);
  const soft = [['Coke', 0], ['Diet Coke', 0], ['Sprite', 0], ['Dr Pepper', 0], ['Lemonade', 0], ['Powerade', 0], ['Horchata instead', 350], ['Cebada instead', 350]];

  // Milkshake as the drink of any combo. Kept at the end of each list so saved tickets keep their choices.
  const SHAKE_UP = 350;
  const shakes = [['Banana milkshake instead', SHAKE_UP], ['Strawberry milkshake instead', SHAKE_UP]];
  // Coconut milk as the drink of any combo, in its three flavors. Also at the end of each list.
  const COCO_UP = 400;
  const cocos = [['Coconut milk instead', COCO_UP], ['Mango coconut milk instead', COCO_UP], ['Strawberry coconut milk instead', COCO_UP]];

  // extra = price of each pick past n (these groups have no fixed limit, only a sanity cap)
  // Modifier groups. n = how many picks the guest must make (counts can repeat).
  const groups = {
    f1:   { label: 'Pupusa flavor', n: 1, opts: flav(SPECIAL) },
    f2:   { label: 'Choose your pupusas', n: 2, extra: 450, cap: 40, opts: flav(SPECIAL) },
    f2c:  { label: 'Choose your pupusas', n: 2, extra: 450, cap: 40, opts: flav(0) },
    f2z:  { label: 'Choose your pupusas (any flavor)', n: 2, extra: 450, cap: 40, opts: flav(0) },
    f6:   { label: 'Choose 6 pupusas', n: 6, opts: flav(70) },
    meat: { label: 'Meat', n: 1, opts: [['Chicken', 0], ['Carne asada', 0]] },
    side2:{ label: 'Choose your sides', n: 2, extra: 350, cap: 3, xname: 'Extra side', opts: [['Rice', 0], ['Fries', 0], ['Salad', 0]] },
    ssal: { label: 'Salsa', n: 0, max: 1, opts: [['Salsa on the side', 0]] },   // only when they ask for it
    cook: { label: 'Cookie flavor', n: 1, opts: [['Red Velvet', 0], ['Triple Chocolate', 0], ['Peanut', 0], ['Choco Chip', 0], ['Oatmeal', 0], ['Marshmallow', 0]] },
    // Drinks: same choices and upcharges as the Square menu.
    sd:   { label: 'Soft drink', n: 1, opts: [...soft, ['Glass Coke instead', GLASS_UP, 'g'], ['Glass Dr Pepper instead', GLASS_UP, 'g'], ...glassPop, ['Glass Fanta instead', GLASS_UP, 'g'], ...shakes, ...cocos] },   // combos
    kidd: { label: 'Kids drink', n: 1, opts: [...soft.slice(0, 6), ['Hi-C juice box', 0], ['Orange juice', 200], ...shakes, ...cocos] },   // included with every kids meal
    sdp:  { label: 'Soft drink', n: 1, opts: soft },   // a soft drink on its own
    sd16: { label: 'Drink (16 oz)', n: 1, opts: [['Coke', 0], ['Diet Coke', 0], ['Sprite', 0], ['Blue Powerade', 0], ['Lemonade', 0], ['Dr Pepper', 0], ['Glass Coke instead', GLASS_UP, 'g'], ['Glass Dr Pepper instead', GLASS_UP, 'g'], ['Glass Fanta instead', GLASS_UP, 'g'], ['Horchata instead', 350], ['Cebada instead', 350], ...glassPop, ...shakes, ...cocos] },
    // onion rings in place of the side that comes with a combo
    rgf:  { label: 'Side upgrade', n: 0, max: 1, opts: [['Onion rings instead of fries', 200]] },
    rgh:  { label: 'Side upgrade', n: 0, max: 1, opts: [['Onion rings instead of hash brown', 200]] },
    rgp:  { label: 'Side upgrade', n: 0, max: 1, opts: [['Onion rings instead of plantains', 200]] },
    glc:  { label: 'Drink', n: 1, opts: [['Glass Coke', 0], ['Glass Dr Pepper', 0], ['Jarritos Mandarin', 0], ['Jarritos Mango', 0], ['Jarritos Pineapple', 0], ['Jarritos Tamarind', 0], ['Jarritos Mexican Cola', 0], ['Mundet Apple', 0], ['Glass Fanta', 0], ['Sangria', 0], ...shakes, ['Horchata instead', 350], ['Cebada instead', 350], ...cocos] },
    gls:  { label: 'Soda flavor', n: 1, opts: [['Coke', 0], ['Dr Pepper', 0], ['Jarritos Mango', 0], ['Jarritos Tamarind', 0], ['Sangria', 0], ['Jarritos Pineapple', 0], ['Jarritos Mandarin', 0], ['Jarritos Mexican Cola', 0], ['Mundet Apple', 0], ['Fanta', 0]] },
    coco: { label: 'Coconut milk flavor', n: 0, max: 1, opts: [['Coconut', 0], ['Mango', 0], ['Strawberry', 0]] },
    eggs: { label: 'Eggs', n: 1, opts: [['Fried', 0], ['Scrambled', 0], ['Over easy', 0], ['Over medium', 0], ['Over hard', 0]] },
    caf:  { label: 'Changes', n: 0, max: 14, opts: [['No beans', 0], ['No shredded cheese', 0], ['No ranch', 0], ['No pico', 0], ['No sour cream', 0], ['No ribeye steak', 0], ['No avocado', 0],
      ['Extra ribeye steak', 750], ['Extra beans', 75], ['Extra shredded cheese', 50], ['Extra ranch', 25], ['Extra pico', 50], ['Extra avocado', 75], ['Extra sour cream', 75]] }
  };
  // Groups with n: 0 are optional: each choice can be picked once, up to max.

  // [id, name, price, description, [group ids]]
  const cats = [
    ['Breakfast', [
      ['mush-om', 'Mushroom Omelette', 928, 'Mushrooms, onions, bacon, 3 eggs, mozzarella, house potatoes.'],
      ['steak-om', 'Steak Omelette', 1327, 'Carne asada, onions, tomato, 3 eggs, shredded cheese, house potatoes.'],
      ['sup-om', 'Supreme Omelette', 1030, 'Sausage, bacon, ham, onions, tomato, 3 eggs, shredded cheese, house potatoes.'],
      ['bk-burger', 'Breakfast Burger', 682, 'Beef patty, hash brown, scrambled egg, bacon, American cheese, mayo, ketchup.'],
      ['full-bk', 'Full Breakfast Sandwich', 775, 'Sourdough, scrambled egg, sausage, ham, bacon, American cheese.'],
      ['croissant', 'Breakfast Croissant', 626, 'Croissant, bacon, American cheese, egg.'],
      ['chorizo', 'Chorizo Burrito', 575, 'Burrito tortilla, chorizo, egg, cheese.'],
      ['muffin', 'English Muffin', 427, 'English muffin, ham, scrambled egg, American cheese.'],
      ['mega', 'Mega Burrito', 724, 'Burrito tortilla, bacon, 2 scrambled eggs, house potatoes, shredded cheese.']
    ]],
    ['Breakfast Combos', [
      ['mega-c', 'Mega Burrito Combo', 1128, 'Mega Burrito with a hash brown and a drink.', ['rgh', 'sd']],
      ['croissant-c', 'Breakfast Croissant Combo', 1030, 'Breakfast Croissant with a hash brown and a drink.', ['rgh', 'sd16']],
      ['steak-om-c', 'Steak Omelette Combo', 1726, 'Steak Omelette with a hash brown and a drink.', ['rgh', 'sd']],
      ['mush-om-c', 'Mushroom Omelette Combo', 1327, 'Mushroom Omelette with a hash brown and a drink.', ['rgh', 'sd16']],
      ['sup-om-c', 'Supreme Omelette Combo', 1425, 'Supreme Omelette with a hash brown and a drink.', ['rgh', 'sd']],
      ['full-bk-c', 'Full Breakfast Combo', 1179, 'Full Breakfast Sandwich with a hash brown and a drink.', ['rgh', 'sd']],
      ['muffin-c', 'English Muffin Combo', 826, 'English Muffin sandwich with a hash brown and a drink.', ['rgh', 'sd']],
      ['bk-burger-c', 'Breakfast Burger Combo', 1077, 'Breakfast Burger with a hash brown and a drink.', ['rgh', 'sd']],
      ['chorizo-c', 'Chorizo Burrito Combo', 1030, 'Chorizo Burrito with a hash brown and a drink.', ['rgh', 'sd']]
    ]],
    ['Breakfast Platters', [
      ['tipico', 'Típico', 1476, 'Refried beans, plantains, 2 eggs, bacon, sour cream, handmade tortilla.', ['eggs']],
      ['pancake', 'Pancake Plate', 928, '3 pancakes with whipped cream, mango & caramel.'],
      ['canadian', 'Canadian Platter', 1476, '2 pancakes with whipped cream & caramel, bacon, 2 eggs any style, house potatoes topped with cheese.', ['eggs']],
      ['steak-bk', 'Steak Breakfast', 1578, 'Ribeye steak, 2 eggs any style, house potatoes topped with cheese, white toast. Salsa if you ask for it.', ['eggs', 'ssal']],
      ['plantain-pl', 'Plantain Platter', 1128, '6 plantains, pinto beans, sour cream.']
    ]],
    ['Pupusas', [
      ['pupusa', 'Pupusa', 478, 'One handmade pupusa with curtido and salsa. Revuelta $4.78, specialty flavors $5.78.', ['f1']],
      ['pup-meal', 'Pupusa Meal', 1225, '2 revuelta pupusas with curtido and salsa, and a soft drink. Other flavors +$1 each. Add more pupusas for $4.50 each.', ['f2', 'sd']],
      ['two-horch', '2 Pupusas + Horchata', 1378, 'Two handmade pupusas (any flavor) with curtido and salsa, plus a horchata. Add more pupusas for $4.50 each.', ['f2z']],
      ['country', 'Country Combo', 1578, '2 pupusas (any flavor), 3 plantains, salsa, curtido and a glass-bottle drink. Add more pupusas for $4.50 each.', ['f2c', 'glc']]
    ]],
    ['Pupusa Bundles', [
      ['half-doz', 'Half Dozen Pupusas', 2125, 'Six handmade pupusas with a bigger curtido and salsa. Mix and match your fillings.', ['f6']],
      ['half-plant', 'Half Dozen + Plantains', 2729, 'Six pupusas with a bigger curtido and salsa, plus a side of fried sweet plantains.', ['f6']],
      ['dozen', 'Dozen (all revueltas)', 4227, 'A dozen revuelta pupusas stuffed with chicharrón, beans and cheese, with a bigger curtido and salsa.']
    ]],
    ['Burgers & Entrees', [
      ['chick-sw', 'Chicken Sandwich', 928, 'Sourdough bread, chicken, lettuce, tomato, mayo.'],
      ['bbq', 'BBQ Crunch', 877, '1 patty, American cheese, 2 slices of bacon, onion rings, BBQ sauce.'],
      ['house-bur', 'House Burrito', 1225, 'Rice, beans, chicken or carne asada, pico de gallo, avocado, shredded cheese.', ['meat']],
      ['saborburger', 'Saborburger', 626, '1 patty, American cheese, lettuce, tomato, raw onion, pickles, ketchup, mayo, mustard.'],
      ['double', 'Double Sabor', 877, '2 patties, American cheese, lettuce, tomato, raw onion, pickles, ketchup, mayo, mustard.'],
      ['baleada', 'Baleada Burrito', 877, 'Tortilla, refried beans, queso fresco, sour cream, avocado, 2 scrambled eggs.'],
      ['jalapeno', 'Jalapeño Smashed (1/2 lb)', 1401, 'Half-pound smashed patty with grilled jalapeños, grilled onions, bacon, melted pepper jack and jalapeño sauce.']
    ]],
    ['Lunch Combos', [
      ['chick-sw-c', 'Chicken Sandwich Combo', 1327, 'With fries and a drink.', ['rgf', 'sd']],
      ['bbq-c', 'BBQ Crunch Combo', 1225, 'With fries and a drink.', ['rgf', 'sd']],
      ['house-bur-c', 'House Burrito Combo', 1624, 'Your choice of meat, with fries and a drink.', ['meat', 'rgf', 'sd']],
      ['sabor-c', 'Saborburger Combo', 1030, 'With fries and a drink.', ['rgf', 'sd']],
      ['double-c', 'Double Sabor Combo', 1225, 'With fries and a drink.', ['rgf', 'sd']],
      ['baleada-c', 'Baleada Burrito Combo', 1327, 'With plantains and a drink.', ['rgp', 'sd']],
      ['jalapeno-c', 'Jalapeño Smashed Combo', 2000, 'The new half-pound Jalapeño Smashed with fries and a drink.', ['rgf', 'sd']]
    ]],
    ['Plates', [
      ['asada-fries', 'Carne Asada Fries', 1824, 'Fries, ribeye steak, pinto beans, shredded cheese, pico de gallo, sour cream, ranch, avocado.', ['caf']],
      ['salmon', 'Salmon Platter', 1824, 'Salmon with 2 sides: rice, fries or salad. All 3 for $3.50 more.', ['side2']],
      ['steak', 'Grilled Steak', 1824, 'Ribeye steak with 2 sides: rice, fries or salad. All 3 for $3.50 more.', ['side2']],
      ['las', 'Land, Air, Sea', 2826, 'Chicken, steak, 3 shrimp, tortilla and 2 sides: rice, fries or salad. All 3 for $3.50 more.', ['side2']],
      ['gr-chick', 'Grilled Chicken', 1624, 'Grilled chicken with 2 sides: rice, fries or salad. All 3 for $3.50 more.', ['side2']],
      ['ch-salad', 'Chicken Salad', 1578, 'Grilled chicken over lettuce, avocado, tomato, carrots, shredded cheese, dressing on the side.'],
      ['chicharron', 'Chicharrón Platter', 1824, '8 oz of chicharrón, 6 oz of rice, 6 oz of red beans, 2 eggs, avocado and 2 handmade Salvadoran-style tortillas.', ['eggs']],
      ['machomen', 'Machomen Plate', 2826, 'Ribeye, chicken fillet, plantains, red beans, rice, avocado, sour cream, 2 handmade tortillas.']
    ]],
    ['Soup', [
      ['caldo', 'Caldo de Res', 1977, 'Beef ribs, potatoes, squash, cabbage, corn, rice, 2 tortillas, half a lemon.']
    ]],
    // board prices $5.75, $5.75 and $5.99 plus $0.25, then rounded up so the price with tax ends in 0 or 5 (Dec 29, 2026)
    ['Kids Menu', [
      ['kid-cheese', 'Kids Grilled Cheese', 603, 'Grilled cheese with fries and a kids drink.', ['kidd']],
      ['kid-burger', 'Jr Cheeseburger', 603, 'Cheeseburger with pickles, ketchup, mayo and mustard. Comes with fries and a kids drink.', ['kidd']],
      ['kid-nuggets', 'Kids Chicken Nuggets', 626, '3 big, crispy, hand-breaded nuggets with fries and a kids drink.', ['kidd']]
    ]],
    ['Sides', [
      ['rings', 'Onion Rings', 427, 'Crispy golden onion rings.'],
      ['fries', 'French Fries', 376, 'Crispy golden fries.'],
      ['plantains', 'Plantains', 427, 'Golden fried sweet plantains.'],
      ['hashbrown', 'Hash Brown', 278, 'Crispy golden hash brown.'],
      ['beans', 'Beans', 376, 'Side of beans.'],
      ['side-salad', 'Side Salad', 506, 'Fresh side salad with dressing.'],
      ['curtido', 'Curtido (4 oz)', 125, 'Extra cup of curtido, the tangy cabbage slaw for pupusas.'],
      ['salsa', 'Pupusa Salsa (4 oz)', 278, 'Extra cup of our red pupusa salsa.']
    ]],
    // every extra here has a photo (see extraPics); one without a photo stays off the menu
    ['Extras', [
      ['bacon', 'Bacon (2 slices)', 275, 'Side of bacon.'],
      ['rice', 'Rice', 376, 'Side of rice.'],
      ['rice-beans', 'Rice + Beans (Mix)', 376, 'Side of rice and beans, mixed.'],
      ['eggs2', '2 Eggs', 325, 'Side of 2 eggs.', ['eggs']],
      ['avocado', 'Avocado', 325, 'Side of avocado.'],
      ['queso', 'Queso Fresco', 325, 'Side of queso fresco.'],
      ['sour-cream', 'Sour Cream (2 oz)', 232, 'Cup of sour cream.'],
      ['tortilla', 'Tortilla', 125, 'One handmade tortilla.'],
      ['lime', 'Extra Lime / Lemon', 79, 'Extra lime or lemon.']
    ]],
    ['Sweets', [
      ['chocoflan', 'Chocoflan', 478, 'Chocolate cake topped with creamy caramel flan.'],
      ['tres-leches', 'Tres Leches', 478, 'Sponge cake soaked in three milks and topped with whipped cream.'],
      ['mango', 'Mango Mousse', 325, 'Light, creamy mango mousse.'],
      ['mocha', 'Mocha Mousse', 325, 'Light, creamy mocha mousse.'],
      ['apple-pie', 'Caramel Apple Pie', 626, 'Apple pie with a sweet caramel drizzle.'],
      ['cheesecake', 'White Choc Raspberry Cheesecake', 626, 'White chocolate cheesecake with a raspberry swirl.'],
      ['cinnamon', 'Cinnamon Roll', 529, 'Soft cinnamon roll with sweet icing.'],
      ['meringues', 'Meringues', 529, 'Salvadoran meringues (espumillas).'],
      ['cookie', 'NY Style Cookie', 427, 'Six flavors: triple chocolate, red velvet, oatmeal, peanut, marshmallow and choco chip.', ['cook']]
    ]],
    ['Drinks', [
      ['horchata', 'Horchata', 529, 'Sweet, creamy horchata with a touch of cinnamon.'],
      ['cebada', 'Cebada', 529, 'Traditional Salvadoran barley drink.'],
      ['monster', 'White Monster', 450, 'Monster Energy Zero Ultra.'],
      ['coffee', 'Coffee', 325, 'Hot brewed coffee.'],
      ['hot-choc', 'Hot Chocolate', 427, 'Rich, creamy hot chocolate.'],
      ['water', 'Water Bottle', 176, 'Bottled water.'],
      ['banana-shake', 'Banana Milkshake', 729, 'Topped with whipped cream.'],
      ['straw-shake', 'Strawberry Milkshake', 729, 'Topped with whipped cream.'],
      ['kola', 'Kolashampan', 427, 'The classic Salvadoran soda.'],
      ['kola2l', 'Kolashampan 2 Liter', 682, '2-liter bottle of Kolashampan.'],
      ['glass', 'Glass Bottle Soda', 376, 'Glass-bottle soda. Pick your flavor.', ['gls']],
      ['coconut', 'Coconut Milk', 575, 'Refreshing coconut milk drink.', ['coco']],
      ['soda32', 'Soft Drink 32 oz', 376, '32 oz soft drink. Pick your flavor.', ['sdp']],
      ['soda16', 'Soft Drink 16 oz', 278, '16 oz soft drink. Pick your flavor.', ['sdp']],
      ['oj', 'Orange Juice', 427, 'Cold orange juice.']
    ]],
    ['Snacks', [
      ['sweet-bread', 'Toasted Salvadoran Sweet Bread', 1276, 'Great with coffee.'],
      ['rana', 'Rana Party Chips', 626, 'Bag of Rana Party Chips.']
    ]]
  ];

  const items = {};
  const categories = cats.map(([name, list]) => ({
    name,
    items: list.map(([id, n, price, desc, g]) => (items[id] = { id, name: n, price, desc, cat: name, groups: g || [] }).id)
  }));

  const extraPics = { bacon: 'bacon', rice: 'rice', 'rice-beans': 'ricebeans', eggs2: 'eggs', avocado: 'avocado', queso: 'queso', 'sour-cream': 'sourcream', tortilla: 'tortilla', lime: 'lime' };
  for (const id in extraPics) items[id].img = 'img/ing/' + extraPics[id] + '.jpg';

  // Paid extras from the register's Ingredients tab: line.ing = {ingredient: 'extra'}. Extras not listed here are free.
  function extraOf(id, name) {
    if (name === 'Bacon') return { name: 'EXTRA Bacon', price: 275 };
    if (name === 'Chorizo') return { name: 'EXTRA Chorizo', price: 200 };
    if (name === 'Patty' || name === 'Patties' || name === 'Beef patty') return /^jalapeno/.test(id) ? { name: 'EXTRA Smashed patty', price: 500 } : { name: 'EXTRA Patty', price: 200 };
    return null;
  }
  const ingMods = line => Object.keys(line.ing || {}).filter(n => line.ing[n] === 'extra').map(n => extraOf(line.id, n)).filter(Boolean);

  // Picks past the included ones. fee marks a price line: the kitchen skips it, since the flavor counts already include these.
  const extraPicks = (g, count) => g.extra && count > g.n ? count - g.n : 0;
  const extraMod = (g, count) => { const x = extraPicks(g, count); return x ? [{ name: x + '× ' + (g.xname || 'Extra pupusa'), price: g.extra * x, fee: true }] : []; };

  // Price one cart line from ids only, so nobody can change a price from the browser.
  // line = {id, qty, picks: {groupId: {optionIndex: count}}, note}
  function priceLine(line) {
    const it = items[line.id];
    if (!it) throw new Error('Unknown item ' + line.id);
    const qty = Math.max(1, Math.min(99, line.qty | 0));
    let unit = it.price;
    const mods = [];
    for (const gid of it.groups) {
      const g = groups[gid];
      const pk = (line.picks && line.picks[gid]) || {};
      let count = 0;
      g.opts.forEach(([name, up], i) => {
        const c = pk[i] | 0;
        if (c > 0) { count += c; unit += up * c; mods.push({ name: (c > 1 ? c + '× ' : '') + name, price: up * c }); }
      });
      extraMod(g, count).forEach(m => { unit += m.price; mods.push(m); });
      if (g.n ? (count < g.n || count > (g.extra ? g.cap : g.n)) : count > g.max || Object.values(pk).some(c => c > 1)) throw new Error(it.name + ': ' + g.label + ' needs ' + (g.n || 'up to ' + g.max));
    }
    ingMods(line).forEach(m => { unit += m.price; mods.push(m); });
    const note = String(line.note || '').slice(0, 140);
    return { id: it.id, name: it.name, qty, unit, total: unit * qty, mods, note, picks: line.picks || {} };
  }

  // How the register groups the menu: few big sections, each with sub-headings.
  const group = list => list.map(([name, subs]) => ({ name, subs: subs.map(s => categories.find(c => c.name === s)) }));
  const sections = group([
    ['Pupusas', ['Pupusas', 'Pupusa Bundles']],
    ['Breakfast', ['Breakfast', 'Breakfast Platters']],
    ['Breakfast Combos', ['Breakfast Combos']],
    ['Burgers & More', ['Burgers & Entrees']],
    ['Lunch Combos', ['Lunch Combos']],
    ['Plates & Soup', ['Plates', 'Soup']],
    ['Sides & Sweets', ['Sides', 'Sweets', 'Snacks']],
    ['Drinks', ['Drinks']],
    ['Kids Menu', ['Kids Menu']],
    ['Extras', ['Extras']]
  ]);
  // The online store's tabs, in order: desserts and sides are split there. The register keeps its own buttons above.
  const webSections = group([
    ['Pupusas', ['Pupusas', 'Pupusa Bundles']],
    ['Breakfast', ['Breakfast', 'Breakfast Platters']],
    ['Breakfast Combos', ['Breakfast Combos']],
    ['Burgers & More', ['Burgers & Entrees']],
    ['Lunch Combos', ['Lunch Combos']],
    ['Plates & Soup', ['Plates', 'Soup']],
    ['Kids Menu', ['Kids Menu']],
    ['Desserts', ['Sweets']],
    ['Sides', ['Sides', 'Snacks']],
    ['Extras', ['Extras']],
    ['Drinks', ['Drinks']]
  ]);

  // Items with a photo in img/<id>.jpg (from the restaurant's own photo library).
  const photos = 'chocoflan rana tres-leches rings hashbrown beans side-salad curtido salsa apple-pie asada-fries chorizo-c chorizo baleada-c baleada banana-shake bbq-c bbq bk-burger-c bk-burger caldo canadian cebada ch-salad cheesecake chicharron chick-sw-c chick-sw cinnamon coconut coffee cookie country croissant-c croissant double-c double dozen fries full-bk-c full-bk glass gr-chick half-doz half-plant horchata hot-choc house-bur-c house-bur jalapeno-c jalapeno kola kola2l las machomen mango mega-c mega meringues mocha kid-burger kid-cheese kid-nuggets monster muffin-c muffin mush-om-c mush-om oj pancake plantain-pl plantains pup-meal pupusa sabor-c saborburger salmon soda16 soda32 steak-bk steak-om-c steak-om steak straw-shake sup-om-c sup-om sweet-bread tipico two-horch water'.split(' ');
  photos.forEach(id => { if (items[id]) items[id].img = 'img/' + id + '.jpg'; });
  ['jalapeno', 'jalapeno-c', 'chorizo', 'chorizo-c'].forEach(id => { items[id].isNew = true; });

  // Top of the online store. Images are the restaurant's own flyers.
  const featured = [
    { id: 'chorizo', img: 'img/feat-chorizo.jpg', bg: '#fdeee6', flyer: true },   // flyer: a 5:7 poster that already says NEW
    { id: 'jalapeno', img: 'img/feat-burger.jpg', bg: '#fdefe7', flyer: true },
    { id: 'cookie', img: 'img/cookie.jpg', bg: '#fff' }
  ];

  const M = {
    restaurant: 'Sabor Latino Café & Pupusería',
    sections, webSections, featured,
    cutoff: 10,   // online orders stop this many minutes before closing
    hours: { 0: [8, 17], 1: [8, 20], 2: [8, 20], 3: [8, 20], 4: [8, 20], 5: [8, 20], 6: [8, 20] },
    defaults: { taxRate: 7.75, prepMin: 20, online: true, soldOut: { 'apple-pie': true, 'sweet-bread': true } },
    groups, categories, items, priceLine, extraMod, extraOf, ingMods
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.MENU = M;
})(this);
