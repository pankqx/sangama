// A finished chat to look around in without any key. Written by hand: no model said this, and it says so.
const A = 'Model one', B = 'Model two'
const done = (slot, model, text) => ({ slot, provider: 'sample', model, text, status: 'done', ms: 0, error: '' })
export const sample = () => ({
  id: 'sample', title: 'Sample: learning to cook', at: Date.now(), changed: Date.now(), cur: 's2', part: 'both',
  turns: {
    s1: { id: 's1', sample: true, parent: '', from: 'both', at: 1, mode: 'both', q: 'I can only make noodles. How do I learn to cook properly in a month?', reviews: [],
      answers: [
        done('a', A, '## Learn five dishes, not fifty\n\nPick five dishes you already like to eat and repeat each one **four times**. The fourth time is where the learning is.\n\n1. A dal\n2. A vegetable stir-fry\n3. Rice, without a cooker\n4. An egg dish\n5. One thing for guests\n\nBuy one good knife. Everything else can wait.'),
        done('b', B, '## Learn techniques, then dishes follow\n\nMost home cooking is four techniques:\n\n| Week | Technique | Practise with |\n|---|---|---|\n| 1 | Cutting evenly | Onions, daily |\n| 2 | Tempering spices | Dal, potatoes |\n| 3 | Heat control | Eggs, rotis |\n| 4 | Seasoning by taste | Anything |\n\nTaste at every step. Recipes cannot tell you how salty *your* salt is.')],
      final: done('final', A, '**Repeat five dishes, and choose them so that each week trains one technique.** Week 1: chop onions for a stir-fry. Week 2: temper spices for dal. Week 3: eggs, for heat control. Week 4: cook for a friend without a recipe.\n\nStill open: whether four repeats are enough. That depends on how often you cook.') },
    s2: { id: 's2', sample: true, parent: 's1', from: 'a', at: 2, mode: 'both', q: 'Why repeat a dish four times?', reviews: [],
      answers: [
        done('a', A, 'Because each round has a different job. First you follow the recipe. Then you fix what went wrong. Then you get faster. The fourth time you stop looking at the page, and that is when it becomes yours.'),
        done('b', B, 'Repeating keeps everything else the same, so you can see what one change does. Cook a new dish every day and you never find out whether the salt, the heat or the recipe was the problem.')] },
    s3: { id: 's3', sample: true, parent: 's1', from: 'final', at: 3, mode: 'map', q: 'Give me the month as a map', answers: [], reviews: [],
      cards: [
        { title: 'Week 1: the knife', text: 'Chop two onions a day. Aim for even pieces, not speed. They go into a stir-fry.' },
        { title: 'Week 2: spices in oil', text: 'Heat the oil, add cumin, wait for it to crackle. Pour it over dal and listen.' },
        { title: 'Week 3: the flame', text: 'Cook eggs on low, medium and high heat on one morning. Taste all three.' },
        { title: 'Week 4: no recipe', text: 'Invite one friend. Cook what you have practised, and season only by tasting.' }] },
  },
})
