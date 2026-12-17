import { describe, expect, it } from 'vitest';
import { categoriseProduct, type CategoryCandidate } from '../src/category-keywords.js';

// Subcategories as seeded (name + parent), enough to reproduce the live misplacements found 17 Dec.
const C: CategoryCandidate[] = [
  ['Office furniture', 'Office and Business'], ['Office stationery', 'Office and Business'], ['Cookware', 'Home and Kitchen'],
  ['Home decoration', 'Home and Kitchen'], ['Home entertainment', 'Electronics'], ['Lighting', 'Home and Kitchen'], ['Furniture', 'Home and Kitchen'],
  ["Women's clothing", 'Fashion and Lifestyle'], ["Men's clothing", 'Fashion and Lifestyle'], ['Bags', 'Fashion and Lifestyle'],
  ['Watches', 'Fashion and Lifestyle'], ['Fashion accessories', 'Fashion and Lifestyle'], ['Hair care', 'Beauty and Personal Care'],
  ['Grooming accessories', 'Beauty and Personal Care'], ['Beauty accessories', 'Beauty and Personal Care'], ['Mobile accessories', 'Electronics'],
  ['Car accessories', 'Automobile Accessories'], ['Pet accessories', 'Pet Products'], ['Grooming accessories', 'Pet Products'],
  ['Pet toys', 'Pet Products'], ['Sports equipment', 'Sports and Fitness'], ['Fitness accessories', 'Sports and Fitness'], ['Pet furniture', 'Pet Products'], ['Cleaning accessories', 'Home and Kitchen'],
].map(([name, parent], i) => ({ id: `c${i}`, name, parent }));
const cat = (title: string, src?: string) => { const r = categoriseProduct(title, src, C); return r ? `${r.name}|${C.find((c) => c.id === r.id)!.parent}` : null; };

describe('categoriseProduct (A10 rules v2)', () => {
  it('fixes the four live misplacements', () => {
    expect(cat('Creative Cute Cat Paws Glass Tiger Paws Mug Office Coffee Mug Tumbler Personality Breakfast Milk Porcelain Cup Gift')).toBe('Cookware|Home and Kitchen');
    expect(cat('Credit Card Holder Smart Minimalist Wallet Pocket Men Women Slim Cardholder Bank Secure Creditcard Case')).toBe('Bags|Fashion and Lifestyle');
    expect(cat('Modern Minimalist Furnishings Decorative Blackout Curtains')).toBe('Home decoration|Home and Kitchen');
    expect(cat('Pet Hair Remover Mitt Pet Hair Remover Gloves Deshedding Brush Glove For Dog Cat Rabbit With Long Short Curly Hair')).toBe('Grooming accessories|Pet Products');
  });
  it('keeps right answers right', () => {
    expect(cat('Women PU Leather Handbags Ladies Large Capacity Tote Bag')).toBe('Bags|Fashion and Lifestyle');
    expect(cat('Stainless Steel Mesh Belt Fashion Watch Men')).toBe('Watches|Fashion and Lifestyle');
    expect(cat('Power Bank 20000mAh')).toBe('Mobile accessories|Electronics');
    expect(cat('Women Summer Floral Maxi Dress')).toBe("Women's clothing|Fashion and Lifestyle");
    expect(cat('Ergonomic Office Chair with Lumbar Support')).toBe('Furniture|Home and Kitchen');
    expect(cat('Hair Straightener Brush')).toBe('Hair care|Beauty and Personal Care');
    expect(cat('Interactive Cat Toy Ball for Cats')).toBe('Pet toys|Pet Products');
    expect(cat('Dog Leash Reflective')).toBe('Pet accessories|Pet Products');
  });
  it('football shirts are sports equipment, not home entertainment (live re-check 17 Dec)', () => {
    expect(cat('AC Milan Away Player Version Soccer Jersey 2025/26 - L', 'Sports & Entertainment')).toBe('Sports equipment|Sports and Fitness');
    expect(cat('Olympique Lyonnais Away Soccer Jersey 2025/26 - L')).toBe('Sports equipment|Sports and Fitness');
    expect(cat('Mystery Gadget', 'Sports & Entertainment')).toBeNull(); // broad feed text alone decides nothing
    expect(cat('4K Mini Projector for Home Theater')).toBe('Home entertainment|Electronics');
  });
  it('matches whole words only and guesses nothing', () => {
    expect(cat('Lightweight Thermos')).toBeNull(); // "light" inside "lightweight" is not Lighting
    expect(cat('Mystery Widget')).toBeNull();
    expect(cat('Women Men Unisex Gift')).toBeNull(); // audience words alone never decide
  });
});
