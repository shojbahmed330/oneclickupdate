// Demo data for the e-commerce archetype. Phase 0 is deliberately explicit:
// the ShopWave schema is Products/Cart/Wishlist/Orders/Users. A generic seed
// generator for every archetype is a later phase.

import { EditUnsupported } from "./edit.ts";
import { ensureTestFiles } from "./tests.ts";
import type { Workspace } from "./tools/fs.ts";

const SEED_PATH = "lib/core/storage/seed_data.dart";
const MAIN_PATH = "lib/main.dart";

type SeedProduct = {
  id: string;
  en: string;
  bn: string;
  descEn: string;
  descBn: string;
  price: number;
  category: string;
  color: string;
  rating: number;
  stock: number;
  featured: boolean;
};

const PRODUCTS: SeedProduct[] = [
  { id: "p1", en: "Wireless Headphones", bn: "ওয়্যারলেস হেডফোন", descEn: "Over-ear Bluetooth headphones with 30-hour battery.", descBn: "৩০ ঘণ্টা ব্যাটারির ওভার-ইয়ার ব্লুটুথ হেডফোন।", price: 3499, category: "Electronics", color: "#00695C", rating: 4.6, stock: 12, featured: true },
  { id: "p2", en: "Smart Watch", bn: "স্মার্ট ওয়াচ", descEn: "Fitness tracking, heart rate and notifications.", descBn: "ফিটনেস ট্র্যাকিং, হার্ট রেট ও নোটিফিকেশন।", price: 4999, category: "Electronics", color: "#1E40AF", rating: 4.5, stock: 8, featured: true },
  { id: "p3", en: "Bluetooth Speaker", bn: "ব্লুটুথ স্পিকার", descEn: "Portable speaker with deep bass and 12-hour play.", descBn: "গভীর বেজ ও ১২ ঘণ্টা প্লেটাইমের পোর্টেবল স্পিকার।", price: 2299, category: "Electronics", color: "#0F766E", rating: 4.4, stock: 15, featured: false },
  { id: "p4", en: "Cotton Panjabi", bn: "কটন পাঞ্জাবি", descEn: "Breathable cotton panjabi for everyday wear.", descBn: "প্রতিদিনের ব্যবহারের আরামদায়ক কটন পাঞ্জাবি।", price: 1899, category: "Fashion", color: "#7C3AED", rating: 4.7, stock: 20, featured: true },
  { id: "p5", en: "Women's Handbag", bn: "মহিলাদের হ্যান্ডব্যাগ", descEn: "Compact handbag with adjustable shoulder strap.", descBn: "অ্যাডজাস্টেবল স্ট্র্যাপের কমপ্যাক্ট হ্যান্ডব্যাগ।", price: 2499, category: "Fashion", color: "#DB2777", rating: 4.3, stock: 10, featured: false },
  { id: "p6", en: "Sneakers", bn: "স্নিকার্স", descEn: "Lightweight sneakers with cushioned sole.", descBn: "কুশনযুক্ত সোলের হালকা স্নিকার্স।", price: 2999, category: "Fashion", color: "#EA580C", rating: 4.6, stock: 18, featured: true },
  { id: "p7", en: "Ceramic Mug Set", bn: "সিরামিক মগ সেট", descEn: "Set of four handmade ceramic mugs.", descBn: "চারটি হ্যান্ডমেড সিরামিক মগের সেট।", price: 899, category: "Home", color: "#B45309", rating: 4.2, stock: 30, featured: false },
  { id: "p8", en: "Cotton Bedsheet", bn: "কটন বেডশিট", descEn: "Soft double-size cotton bedsheet with two pillow covers.", descBn: "দুই বালিশের কভারসহ নরম ডাবল সাইজ কটন বেডশিট।", price: 1599, category: "Home", color: "#047857", rating: 4.5, stock: 14, featured: false },
  { id: "p9", en: "Table Lamp", bn: "টেবিল ল্যাম্প", descEn: "Warm LED table lamp with a wooden base.", descBn: "কাঠের বেসের উষ্ণ এলইডি টেবিল ল্যাম্প।", price: 1299, category: "Home", color: "#D97706", rating: 4.4, stock: 9, featured: false },
  { id: "p10", en: "Face Serum", bn: "ফেস সিরাম", descEn: "Vitamin C serum for daily glow.", descBn: "প্রতিদিনের উজ্জ্বলতার জন্য ভিটামিন সি সিরাম।", price: 799, category: "Beauty", color: "#BE123C", rating: 4.6, stock: 25, featured: true },
  { id: "p11", en: "Herbal Shampoo", bn: "হারবাল শ্যাম্পু", descEn: "Gentle herbal shampoo for all hair types.", descBn: "সব ধরনের চুলের জন্য মৃদু হারবাল শ্যাম্পু।", price: 499, category: "Beauty", color: "#15803D", rating: 4.3, stock: 40, featured: false },
  { id: "p12", en: "Perfume", bn: "পারফিউম", descEn: "Long-lasting floral perfume, 50 ml.", descBn: "দীর্ঘস্থায়ী ফ্লোরাল পারফিউম, ৫০ মিলি।", price: 2199, category: "Beauty", color: "#9333EA", rating: 4.7, stock: 11, featured: true },
];

function seedDart(): string {
  const q = (value: string) =>
    value.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\$/g, "\\$");
  const rows = PRODUCTS.map((product) => `      ProductsCompanion.insert(
        id: '${q(product.id)}',
        nameEn: '${q(product.en)}',
        nameBn: '${q(product.bn)}',
        descriptionEn: const Value('${q(product.descEn)}'),
        descriptionBn: const Value('${q(product.descBn)}'),
        price: ${product.price},
        category: '${q(product.category)}',
        imageColor: '${q(product.color)}',
        rating: const Value(${product.rating}),
        stock: const Value(${product.stock}.0),
        isFeatured: const Value(${product.featured}),
      ),`).join("\n");

  return `import 'package:drift/drift.dart';
import 'package:flutter/foundation.dart';

import 'local_db.dart';

String _demoHash(String value) =>
    value.codeUnits.fold<int>(0, (a, b) => (a * 31 + b) & 0x7fffffff).toString();

/// Seeds a small demo catalogue and a demo account once, so first-run screens
/// are not empty. User data added later is never overwritten.
Future<void> seedDemoData() async {
  final existing = await localDb.select(localDb.products).get();
  if (existing.isNotEmpty) return;

  await localDb.batch((batch) {
    batch.insertAll(localDb.products, [
${rows}
    ]);
    batch.insertAll(localDb.users, [
      UsersCompanion.insert(
        id: 'u1',
        name: 'Demo Shopper',
        email: 'demo@shopwave.app',
        phone: const Value('01700000000'),
        passwordHash: _demoHash('password'),
      ),
    ]);
  });
  debugPrint('Seeded ${PRODUCTS.length} demo products and the demo account.');
}
`;
}

export function seedEcommerce(workspace: Workspace): { changed: string[]; products: number } {
  const db = workspace.get("lib/core/storage/local_db.dart") ?? "";
  if (!/class Products extends Table/.test(db) || !/class Users extends Table/.test(db)) {
    throw new EditUnsupported("This project is not the e-commerce schema yet.");
  }

  workspace.set(SEED_PATH, seedDart());

  const dbPath = "lib/core/storage/local_db.dart";
  let nextDb = workspace.get(dbPath) ?? "";
  let dbChanged = false;
  if (!nextDb.includes("forTesting")) {
    const patched = nextDb.replace(
      /(class LocalDb extends _\$LocalDb \{\s*\n)/,
      "$1  LocalDb.forTesting(QueryExecutor executor) : super(executor);\n",
    );
    if (patched !== nextDb) {
      nextDb = patched;
      dbChanged = true;
    }
  }
  if (!nextDb.includes("useTestLocalDb")) {
    const patched = nextDb.replace(
      "LocalDb? _instance;",
      "LocalDb? _instance;\n\nvoid useTestLocalDb(LocalDb db) => _instance = db;",
    );
    if (patched !== nextDb) {
      nextDb = patched;
      dbChanged = true;
    }
  }
  if (dbChanged) workspace.set(dbPath, nextDb);

  const changed: string[] = [SEED_PATH];
  if (dbChanged) changed.push(dbPath);

  const main = workspace.get(MAIN_PATH) ?? "";
  if (!main.includes("seed_data.dart")) {
    let next = main.replace(
      "import 'core/errors.dart';",
      "import 'core/errors.dart';\nimport 'core/storage/seed_data.dart';",
    );
    next = next.replace(
      "void main() {",
      "Future<void> main() async {\n  WidgetsFlutterBinding.ensureInitialized();",
    );
    next = next.replace(
      "  runApp(const OneClickApp());",
      "  try {\n    await seedDemoData();\n  } catch (error, stack) {\n    debugPrint('Demo seed failed: $error');\n    debugPrintStack(stackTrace: stack);\n  }\n  runApp(const OneClickApp());",
    );
    if (!next.includes("seedDemoData") || next === main) {
      throw new EditUnsupported("Could not update main.dart for the demo seed.");
    }
    workspace.set(MAIN_PATH, next);
    if (!changed.includes(MAIN_PATH)) changed.push(MAIN_PATH);
  }

  for (const file of ensureTestFiles(workspace, { ecommerce: true })) {
    if (!changed.includes(file)) changed.push(file);
  }

  return { changed, products: PRODUCTS.length };
}
