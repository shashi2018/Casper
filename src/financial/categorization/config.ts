/**
 * Casper Transaction Categorization Engine - Configuration
 * 
 * Configuration management for the transaction categorization system
 * including default categories, ML model settings, and rule definitions.
 * 
 * @module @casper/financial/categorization/config
 */

import { 
  TransactionCategory, 
  CategorizationRule, 
  CategorizationEngineConfig,
  DefaultCategoryTemplate,
  DEFAULT_CATEGORIZATION_ENGINE_CONFIG 
} from './types';

/**
 * Default personal finance categories
 */
export const DEFAULT_PERSONAL_FINANCE_CATEGORIES: TransactionCategory[] = [
  {
    id: 'groceries',
    name: 'Groceries',
    description: 'Food and grocery purchases from supermarkets and grocery stores',
    isDefault: true,
    isActive: true,
    keywords: ['grocery', 'supermarket', 'food', 'market', 'fresh', 'organic', 'produce'],
    merchantPatterns: ['whole foods', 'trader joe', 'kroger', 'safeway', 'publix', 'aldi', 'costco', 'walmart supercenter', 'target grocery'],
    color: '#4CAF50',
    icon: '🛒',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'dining',
    name: 'Dining & Restaurants',
    description: 'Restaurant meals, fast food, cafes, and food delivery',
    isDefault: true,
    isActive: true,
    keywords: ['restaurant', 'dining', 'cafe', 'coffee', 'pizza', 'burger', 'sushi', 'delivery', 'food', 'grub', 'uber eats', 'doordash'],
    merchantPatterns: ['mcdonald', 'starbucks', 'chipotle', 'domino', 'pizza hut', 'subway', 'taco bell', 'kfc', 'wendy', 'burger king', 'uber eats', 'doordash', 'grubhub'],
    color: '#FF9800',
    icon: '🍽️',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'transportation',
    name: 'Transportation',
    description: 'Gas, public transit, rideshare, parking, and vehicle expenses',
    isDefault: true,
    isActive: true,
    keywords: ['gas', 'fuel', 'transit', 'uber', 'lyft', 'taxi', 'parking', 'toll', 'metro', 'bus', 'train'],
    merchantPatterns: ['shell', 'chevron', 'exxon', 'bp', 'uber', 'lyft', 'metro', 'transit', 'parking', 'toll'],
    color: '#2196F3',
    icon: '🚗',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'utilities',
    name: 'Utilities',
    description: 'Electric, water, gas, internet, phone, and other utility bills',
    isDefault: true,
    isActive: true,
    keywords: ['electric', 'water', 'gas', 'utility', 'internet', 'phone', 'mobile', 'cable', 'wifi'],
    merchantPatterns: ['electric company', 'water utility', 'gas company', 'comcast', 'att', 'verizon', 't-mobile', 'sprint', 'xfinity', 'spectrum'],
    color: '#9C27B0',
    icon: '💡',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'entertainment',
    name: 'Entertainment',
    description: 'Movies, games, streaming services, hobbies, and recreational activities',
    isDefault: true,
    isActive: true,
    keywords: ['movie', 'theater', 'game', 'netflix', 'spotify', 'hulu', 'disney', 'amazon prime', 'youtube', 'twitch'],
    merchantPatterns: ['netflix', 'spotify', 'hulu', 'disney', 'amazon prime', 'youtube', 'twitch', 'hbo', 'apple music', 'cinema', 'movie'],
    color: '#E91E63',
    icon: '🎬',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'shopping',
    name: 'Shopping',
    description: 'Retail purchases, clothing, electronics, and general merchandise',
    isDefault: true,
    isActive: true,
    keywords: ['shopping', 'retail', 'store', 'amazon', 'clothing', 'electronics', 'fashion'],
    merchantPatterns: ['amazon', 'walmart', 'target', 'best buy', 'macys', 'nordstrom', 'gap', 'old navy', 'h&m', 'zara'],
    color: '#00BCD4',
    icon: '🛍️',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'healthcare',
    name: 'Healthcare & Medical',
    description: 'Medical bills, pharmacy, dental, vision, and health insurance',
    isDefault: true,
    isActive: true,
    keywords: ['medical', 'health', 'doctor', 'hospital', 'pharmacy', 'dental', 'vision', 'cvs', 'walgreens'],
    merchantPatterns: ['cvs', 'walgreens', 'rite aid', 'hospital', 'medical center', 'dental', 'doctor', 'clinic', 'pharmacy'],
    color: '#F44336',
    icon: '🏥',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'housing',
    name: 'Housing & Rent',
    description: 'Rent, mortgage, property taxes, and housing-related expenses',
    isDefault: true,
    isActive: true,
    keywords: ['rent', 'mortgage', 'housing', 'property', 'lease', 'apartment', 'hoa'],
    merchantPatterns: ['rent', 'mortgage', 'property management', 'hoa', 'apartment'],
    color: '#795548',
    icon: '🏠',
    amountRange: { typical: 1500 },
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'insurance',
    name: 'Insurance',
    description: 'Health, auto, home, life, and other insurance premiums',
    isDefault: true,
    isActive: true,
    keywords: ['insurance', 'premium', 'state farm', 'geico', 'progressive', 'allstate'],
    merchantPatterns: ['state farm', 'geico', 'progressive', 'allstate', 'liberty mutual', 'farmers', 'nationwide'],
    color: '#607D8B',
    icon: '🛡️',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'income',
    name: 'Income',
    description: 'Salary, wages, bonuses, and other income',
    isDefault: true,
    isActive: true,
    keywords: ['salary', 'wage', 'payroll', 'direct deposit', 'bonus', 'income', 'paycheck'],
    merchantPatterns: ['payroll', 'direct dep', 'salary', 'company name'],
    color: '#8BC34A',
    icon: '💰',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'transfer',
    name: 'Transfer',
    description: 'Account transfers, payments, and internal movements',
    isDefault: true,
    isActive: true,
    keywords: ['transfer', 'payment', 'internal', 'online transfer'],
    merchantPatterns: ['transfer', 'online pymt', 'autopay', 'auto pay'],
    color: '#673AB7',
    icon: '🔄',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'fees',
    name: 'Fees & Charges',
    description: 'Bank fees, service charges, and penalties',
    isDefault: true,
    isActive: true,
    keywords: ['fee', 'charge', 'penalty', 'service charge', 'maintenance fee', 'overdraft'],
    merchantPatterns: ['fee', 'service charge', 'maintenance fee', 'overdraft', 'nsf'],
    color: '#FF5722',
    icon: '⚠️',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'subscriptions',
    name: 'Subscriptions',
    description: 'Recurring subscription payments and memberships',
    isDefault: true,
    isActive: true,
    keywords: ['subscription', 'membership', 'monthly', 'annual', 'recurring'],
    merchantPatterns: ['subscription', 'membership', 'monthly', 'annual'],
    color: '#3F51B5',
    icon: '📋',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'education',
    name: 'Education',
    description: 'Tuition, books, courses, and educational expenses',
    isDefault: true,
    isActive: true,
    keywords: ['tuition', 'education', 'school', 'university', 'college', 'course', 'book', 'student'],
    merchantPatterns: ['university', 'college', 'school', 'student loan', 'tuition', 'bookstore'],
    color: '#009688',
    icon: '📚',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'travel',
    name: 'Travel',
    description: 'Flights, hotels, vacation expenses, and travel-related purchases',
    isDefault: true,
    isActive: true,
    keywords: ['flight', 'hotel', 'travel', 'airline', 'vacation', 'airbnb', 'booking'],
    merchantPatterns: ['delta', 'united', 'american airline', 'southwest', 'marriott', 'hilton', 'airbnb', 'booking.com', 'expedia'],
    color: '#FFC107',
    icon: '✈️',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'pets',
    name: 'Pets',
    description: 'Pet food, veterinary, grooming, and pet supplies',
    isDefault: true,
    isActive: true,
    keywords: ['pet', 'vet', 'animal', 'dog', 'cat', 'pet food', 'pet supply'],
    merchantPatterns: ['petco', 'petsmart', 'vet', 'veterinary', 'pet food', 'chewy'],
    color: '#8D6E63',
    icon: '🐾',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'personal_care',
    name: 'Personal Care',
    description: 'Haircuts, cosmetics, gym memberships, and personal services',
    isDefault: true,
    isActive: true,
    keywords: ['salon', 'gym', 'fitness', 'spa', 'massage', 'cosmetics', 'beauty'],
    merchantPatterns: ['salon', 'gym', 'fitness', 'planet fitness', 'la fitness', 'spa', 'barber', 'beauty'],
    color: '#E040FB',
    icon: '💆',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'gifts',
    name: 'Gifts & Donations',
    description: 'Gift purchases, charitable donations, and contributions',
    isDefault: true,
    isActive: true,
    keywords: ['gift', 'donation', 'charity', 'contribution', 'present'],
    merchantPatterns: ['gift', 'donation', 'charity', 'church'],
    color: '#FF4081',
    icon: '🎁',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'business_services',
    name: 'Business Services',
    description: 'Professional services, software, and business expenses',
    isDefault: true,
    isActive: true,
    keywords: ['software', 'saas', 'professional', 'consulting', 'business', 'service'],
    merchantPatterns: ['adobe', 'microsoft', 'google cloud', 'aws', 'salesforce', 'slack', 'zoom'],
    color: '#546E7A',
    icon: '💼',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'uncategorized',
    name: 'Uncategorized',
    description: 'Transactions that could not be automatically categorized',
    isDefault: true,
    isActive: true,
    keywords: [],
    merchantPatterns: [],
    color: '#9E9E9E',
    icon: '❓',
    createdAt: new Date(),
    updatedAt: new Date()
  }
];

/**
 * Default rule-based categorization rules
 */
export const DEFAULT_CATEGORIZATION_RULES: CategorizationRule[] = [
  // High-priority rules for specific patterns
  {
    id: 'rule_income_direct_deposit',
    name: 'Income - Direct Deposit',
    description: 'Categorize direct deposits as income',
    priority: 1,
    categoryId: 'income',
    conditions: [
      { field: 'description', matchType: 'contains', value: 'direct dep', caseInsensitive: true },
      { field: 'amount', matchType: 'less_than', value: 0 }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_income_payroll',
    name: 'Income - Payroll',
    description: 'Categorize payroll deposits as income',
    priority: 1,
    categoryId: 'income',
    conditions: [
      { field: 'description', matchType: 'contains', value: 'payroll', caseInsensitive: true },
      { field: 'amount', matchType: 'less_than', value: 0 }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_transfer_online_payment',
    name: 'Transfer - Online Payment',
    description: 'Categorize online payments as transfers',
    priority: 1,
    categoryId: 'transfer',
    conditions: [
      { field: 'description', matchType: 'regex', value: 'online pymt|autopay|auto pay', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_transfer_internal',
    name: 'Transfer - Internal Transfer',
    description: 'Categorize internal transfers',
    priority: 1,
    categoryId: 'transfer',
    conditions: [
      { field: 'description', matchType: 'regex', value: 'transfer|online transfer', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_fee_bank_fee',
    name: 'Fee - Bank Fee',
    description: 'Categorize bank fees',
    priority: 1,
    categoryId: 'fees',
    conditions: [
      { field: 'description', matchType: 'regex', value: 'fee|service charge|maintenance fee', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_fee_overdraft',
    name: 'Fee - Overdraft',
    description: 'Categorize overdraft fees',
    priority: 1,
    categoryId: 'fees',
    conditions: [
      { field: 'description', matchType: 'regex', value: 'overdraft|nsf|non-sufficient', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  // Medium-priority rules for common merchants
  {
    id: 'rule_grocery_whole_foods',
    name: 'Groceries - Whole Foods',
    description: 'Categorize Whole Foods purchases as groceries',
    priority: 10,
    categoryId: 'groceries',
    conditions: [
      { field: 'merchant_name', matchType: 'contains', value: 'whole foods', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_grocery_trader_joes',
    name: 'Groceries - Trader Joe\'s',
    description: 'Categorize Trader Joe\'s purchases as groceries',
    priority: 10,
    categoryId: 'groceries',
    conditions: [
      { field: 'merchant_name', matchType: 'contains', value: 'trader joe', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_dining_restaurant',
    name: 'Dining - Restaurant',
    description: 'Categorize known restaurant chains',
    priority: 10,
    categoryId: 'dining',
    conditions: [
      { field: 'merchant_name', matchType: 'regex', value: 'mcdonald|starbucks|chipotle|domino|pizza hut|subway|taco bell|kfc|wendy|burger king', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_dining_delivery',
    name: 'Dining - Food Delivery',
    description: 'Categorize food delivery services',
    priority: 10,
    categoryId: 'dining',
    conditions: [
      { field: 'merchant_name', matchType: 'regex', value: 'uber eats|doordash|grubhub|postmates', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_transportation_gas',
    name: 'Transportation - Gas',
    description: 'Categorize gas station purchases',
    priority: 10,
    categoryId: 'transportation',
    conditions: [
      { field: 'merchant_name', matchType: 'regex', value: 'shell|chevron|exxon|bp|mobil|sunoco', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_transportation_rideshare',
    name: 'Transportation - Rideshare',
    description: 'Categorize rideshare services',
    priority: 10,
    categoryId: 'transportation',
    conditions: [
      { field: 'merchant_name', matchType: 'regex', value: 'uber|lyft', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_entertainment_streaming',
    name: 'Entertainment - Streaming',
    description: 'Categorize streaming services',
    priority: 10,
    categoryId: 'entertainment',
    conditions: [
      { field: 'merchant_name', matchType: 'regex', value: 'netflix|spotify|hulu|disney|amazon prime|youtube|twitch|hbo', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_shopping_amazon',
    name: 'Shopping - Amazon',
    description: 'Categorize Amazon purchases as shopping',
    priority: 10,
    categoryId: 'shopping',
    conditions: [
      { field: 'merchant_name', matchType: 'contains', value: 'amazon', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_healthcare_pharmacy',
    name: 'Healthcare - Pharmacy',
    description: 'Categorize pharmacy purchases',
    priority: 10,
    categoryId: 'healthcare',
    conditions: [
      { field: 'merchant_name', matchType: 'regex', value: 'cvs|walgreens|rite aid|pharmacy', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_travel_airline',
    name: 'Travel - Airlines',
    description: 'Categorize airline purchases',
    priority: 10,
    categoryId: 'travel',
    conditions: [
      { field: 'merchant_name', matchType: 'regex', value: 'delta|united|american airline|southwest|jetblue|spirit', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'rule_travel_hotel',
    name: 'Travel - Hotels',
    description: 'Categorize hotel purchases',
    priority: 10,
    categoryId: 'travel',
    conditions: [
      { field: 'merchant_name', matchType: 'regex', value: 'marriott|hilton|hyatt|holiday inn|best western', caseInsensitive: true }
    ],
    isActive: true,
    isUserDefined: false,
    matchCount: 0,
    createdAt: new Date(),
    updatedAt: new Date()
  }
];

/**
 * Get default categories by template type
 */
export function getDefaultCategories(template: DefaultCategoryTemplate): TransactionCategory[] {
  switch (template) {
    case DefaultCategoryTemplate.PERSONAL_FINANCE:
      return DEFAULT_PERSONAL_FINANCE_CATEGORIES;
    case DefaultCategoryTemplate.EMPTY:
      return [];
    default:
      return DEFAULT_PERSONAL_FINANCE_CATEGORIES;
  }
}

/**
 * Get default categorization rules
 */
export function getDefaultRules(): CategorizationRule[] {
  return [...DEFAULT_CATEGORIZATION_RULES];
}

/**
 * Get default engine configuration
 */
export function getDefaultEngineConfig(): CategorizationEngineConfig {
  return { ...DEFAULT_CATEGORIZATION_ENGINE_CONFIG };
}

/**
 * Build category lookup map
 */
export function buildCategoryMap(categories: TransactionCategory[]): Map<string, TransactionCategory> {
  const map = new Map<string, TransactionCategory>();
  for (const category of categories) {
    map.set(category.id, category);
  }
  return map;
}

/**
 * Build rule priority queue
 */
export function buildRuleQueue(rules: CategorizationRule[]): CategorizationRule[] {
  return [...rules]
    .filter(rule => rule.isActive)
    .sort((a, b) => a.priority - b.priority);
}

// Re-export for index.ts
export { DEFAULT_CATEGORIZATION_ENGINE_CONFIG } from './types';
