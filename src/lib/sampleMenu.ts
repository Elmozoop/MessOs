import type { MenuItem, WeeklyMenuSlot } from '../types';

const dish = (name: string, grams: number | null): MenuItem => ({ name, grams });

const rice = dish('Rice', 200);
const roti = dish('Roti', 120);
const curd = dish('Curd', 100);

const WEEK: Record<WeeklyMenuSlot['type'], MenuItem[]>[] = [
  {
    breakfast: [dish('Masala dosa', 200), dish('Sambar', 150), dish('Coconut chutney', 40)],
    lunch: [dish('Veg biryani', 350), dish('Raita', 100), dish('Papad', null)],
    dinner: [roti, dish('Paneer butter masala', 150), dish('Gulab jamun', 60)],
  },
  {
    breakfast: [dish('Idli', 180), dish('Sambar', 150), dish('Coconut chutney', 40)],
    lunch: [rice, dish('Dal tadka', 150), dish('Aloo gobi', 120), curd],
    dinner: [roti, dish('Chana masala', 150), rice],
  },
  {
    breakfast: [dish('Poha', 200), dish('Banana', 120)],
    lunch: [rice, dish('Sambar', 150), dish('Beans poriyal', 100), curd],
    dinner: [roti, dish('Mixed veg curry', 150), dish('Dal fry', 120)],
  },
  {
    breakfast: [dish('Aloo paratha', 200), curd, dish('Pickle', null)],
    lunch: [rice, dish('Rajma', 170), dish('Cabbage sabzi', 100)],
    dinner: [roti, dish('Egg curry', 180), rice],
  },
  {
    breakfast: [dish('Upma', 200), dish('Coconut chutney', 40)],
    lunch: [dish('Lemon rice', 250), dish('Potato fry', 100), curd],
    dinner: [roti, dish('Dal makhani', 150), dish('Jeera rice', 180)],
  },
  {
    breakfast: [dish('Pongal', 220), dish('Sambar', 150)],
    lunch: [rice, dish('Kadhi pakora', 180), dish('Bhindi fry', 90)],
    dinner: [dish('Veg pulao', 300), dish('Raita', 100)],
  },
  {
    breakfast: [dish('Puri', 120), dish('Aloo sabzi', 150)],
    lunch: [rice, dish('Dal tadka', 150), dish('Baingan bharta', 120)],
    dinner: [dish('Chole bhature', 300), dish('Onion salad', 40)],
  },
];

/** A starting point staff can load into the menu editor. Weekday 0 is Sunday. */
export const SAMPLE_MENU: WeeklyMenuSlot[] = WEEK.flatMap((day, weekday) =>
  (['breakfast', 'lunch', 'dinner'] as const).map(type => ({ weekday, type, items: day[type] }))
);
