import biryaniImg from '../assets/images/cuisine_biryani_1798301740413.jpg';
import chineseImg from '../assets/images/cuisine_chinese_1798301742180.jpg';
import dessertsImg from '../assets/images/cuisine_desserts_1798301758449.jpg';
import healthyImg from '../assets/images/cuisine_healthy_1798301742554.jpg';
import northIndianImg from '../assets/images/cuisine_north_indian_1798301740537.jpg';
import seafoodImg from '../assets/images/cuisine_seafood_1798301757391.jpg';
import southIndianImg from '../assets/images/cuisine_south_indian_1798301741297.jpg';
import streetFoodImg from '../assets/images/cuisine_street_food_1798301742490.jpg';

const CUISINE_IMAGE_MAP: Record<string, string> = {
  'south indian': southIndianImg,
  'north indian': northIndianImg,
  biryani: biryaniImg,
  chinese: chineseImg,
  'street food': streetFoodImg,
  healthy: healthyImg,
  desserts: dessertsImg,
  seafood: seafoodImg,
};

export function getFoodImage(cuisine?: string | null, dishName?: string | null): string {
  const name = (dishName ?? '').toLowerCase();
  if (name) {
    if (/(dosa|idli|vada|uttapam|sambar|pongal|appam|upma|rasam)/.test(name)) return southIndianImg;
    if (/(biryani|pulao|dum|hyderabadi|khichdi)/.test(name)) return biryaniImg;
    if (/(noodle|hakka|fried rice|manchurian|chilli|momos|schezwan|spring roll|soup)/.test(name)) return chineseImg;
    if (/(chaat|samosa|pani puri|bhel|sev|pav bhaji|vada pav|tikki|kachori|roll)/.test(name)) return streetFoodImg;
    if (/(salad|bowl|quinoa|sprout|grilled|detox|smoothie|wrap|oats)/.test(name)) return healthyImg;
    if (/(gulab jamun|kheer|halwa|rasmalai|kulfi|ice cream|brownie|cake|ladoo|payasam|jalebi|rabri)/.test(name)) return dessertsImg;
    if (/(prawn|shrimp|fish|crab|squid|seafood|salmon|pomfret|lobster)/.test(name)) return seafoodImg;
    if (/(paneer|dal|naan|roti|paratha|tikka|curry|masala|butter|kofta|chole|rajma|korma|kulcha)/.test(name)) return northIndianImg;
  }
  const key = (cuisine ?? '').trim().toLowerCase();
  if (CUISINE_IMAGE_MAP[key]) return CUISINE_IMAGE_MAP[key];
  return northIndianImg;
}
