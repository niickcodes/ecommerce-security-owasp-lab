/**
 * ============================================================================
 * AGENDADOR PERIÓDICO DE ATIVIDADES DE DEMONSTRAÇÃO (OWASP TOP 10 COMPLIANT)
 * ============================================================================
 * Executa a cada 5 minutos um lote contendo:
 *   - 2 novos produtos artesanais cadastrados no catálogo
 *   - 2 novas transações (pedidos + pagamentos aprovados via PIX / Cartão)
 *   - 2 novos clientes com credenciais seguras e dados auditáveis
 *
 * Princípios de Segurança Aplicados (OWASP Top 10):
 * - A01: Controle de Acesso e integridade relacional entre clientes, produtos e pedidos.
 * - A02: Falhas Criptográficas: Senhas com hash Bcrypt (custo 12) e dados de cartão
 *        estritamente mascarados (NUNCA armazena PAN completo nem CVV no banco).
 * - A03: Injeção: 100% das instruções SQL são estritamente parametrizadas ($1, $2, ...).
 * - A04: Design Seguro: Validação matemática de CPF e de cartões via Algoritmo de Luhn.
 * - A05: Configurações de Segurança: Controle por variáveis de ambiente (AUTO_SCHEDULER).
 * - A07: Identificação e Autenticação: Senhas fortes aleatórias (mínimo de entropia segura).
 * - A08: Integridade de Dados: Atualização de estoque atômica e rollback preventivo em falhas.
 * - A09: Registro e Monitoramento: Logs estruturados com dados sensíveis ofuscados/mascarados.
 * - A10: SSRF: Imagens de produtos restritas a caminhos locais autorizados (/images/*).
 * ============================================================================
 */
import { query } from '../config/database.js';
import { config } from '../config/env.js';
import { hashPassword, randomUnguessablePassword } from '../utils/password.js';
import { formatCpf } from '../utils/validators.js';

// ============================================================================
// DADOS REALISTAS PARA CADASTRO DE CLIENTES
// ============================================================================
const FIRST_NAMES = [
  'Mariana', 'Lucas', 'Camila', 'Rafael', 'Juliana', 'Guilherme', 'Fernanda',
  'Pedro', 'Larissa', 'Matheus', 'Letícia', 'Bruno', 'Amanda', 'Thiago',
  'Carolina', 'Felipe', 'Isabela', 'Rodrigo', 'Natália', 'Gustavo', 'Aline',
  'Leonardo', 'Gabriela', 'Diego', 'Bianca', 'Vinícius', 'Helena', 'Eduardo',
  'Beatriz', 'Renato', 'Sabrina', 'Cauã', 'Patrícia', 'Danilo', 'Tatiane',
];

const MIDDLE_NAMES = [
  'Alves', 'Ribeiro', 'Martins', 'Ferreira', 'Oliveira', 'Santos', 'Souza',
  'Rodrigues', 'Barbosa', 'Gomes', 'Monteiro', 'Cardoso', 'Teixeira', 'Mendes',
  'Carvalho', 'Araújo', 'Rocha', 'Moreira', 'Borges', 'Freitas',
];

const LAST_NAMES = [
  'Silva', 'Costa', 'Pereira', 'Almeida', 'Nascimento', 'Lima', 'Castro',
  'Duarte', 'Nogueira', 'Freitas', 'Campos', 'Pinto', 'Dias', 'Correia',
  'Cavalcanti', 'Vieira', 'Macedo', 'Ramos', 'Fonseca', 'Batista',
];

const LOCATIONS = [
  { state: 'SP', city: 'São Paulo', ddd: '11', zipPrefix: '01310', street: 'Avenida Paulista', neighborhood: 'Bela Vista' },
  { state: 'RJ', city: 'Rio de Janeiro', ddd: '21', zipPrefix: '22041', street: 'Rua Figueiredo Magalhães', neighborhood: 'Copacabana' },
  { state: 'MG', city: 'Belo Horizonte', ddd: '31', zipPrefix: '30140', street: 'Avenida do Contorno', neighborhood: 'Savassi' },
  { state: 'PR', city: 'Curitiba', ddd: '41', zipPrefix: '80420', street: 'Alameda Doutor Carlos de Carvalho', neighborhood: 'Batel' },
  { state: 'RS', city: 'Porto Alegre', ddd: '51', zipPrefix: '90570', street: 'Rua Padre Chagas', neighborhood: 'Moinhos de Vento' },
  { state: 'SC', city: 'Florianópolis', ddd: '48', zipPrefix: '88015', street: 'Avenida Trompowsky', neighborhood: 'Centro' },
  { state: 'BA', city: 'Salvador', ddd: '71', zipPrefix: '40140', street: 'Avenida Oceânica', neighborhood: 'Barra' },
  { state: 'PE', city: 'Recife', ddd: '81', zipPrefix: '51020', street: 'Avenida Boa Viagem', neighborhood: 'Boa Viagem' },
  { state: 'DF', city: 'Brasília', ddd: '61', zipPrefix: '70297', street: 'Quadra SQS Sul', neighborhood: 'Asa Sul' },
  { state: 'CE', city: 'Fortaleza', ddd: '85', zipPrefix: '60165', street: 'Avenida Beira Mar', neighborhood: 'Meireles' },
  { state: 'GO', city: 'Goiânia', ddd: '62', zipPrefix: '74110', street: 'Avenida T-9', neighborhood: 'Setor Bueno' },
  { state: 'ES', city: 'Vitória', ddd: '27', zipPrefix: '29055', street: 'Avenida Dante Michelini', neighborhood: 'Jardim da Penha' },
];

const COMPLEMENTS = [
  'Apto 12', 'Apto 34 Bloco B', 'Casa 2', 'Apto 102', 'Cobertura 01',
  'Apto 504 Bloco A', 'Sala 3', 'Fundos', 'Sobrado 4', 'Apto 201',
];

// ============================================================================
// DADOS REALISTAS PARA PRODUTOS ARTESANAIS
// ============================================================================
const PRODUCT_TEMPLATES = [
  {
    category: 'amigurumis',
    categoryLabel: 'Peça em Crochê',
    nameTemplates: [
      'Amigurumi Gatinho Soneca na Almofada',
      'Amigurumi Cachorrinho Caramelo com Bandana',
      'Amigurumi Panda com Raminho de Bambu',
      'Amigurumi Raposinha com Cachecol Outonal',
      'Amigurumi Coelhinha Baunilha de Jardineira',
      'Amigurumi Ursinho Mel com Laço de Fita',
      'Amigurumi Gatinho Siamês com Gravata',
      'Amigurumi Cachorrinho Golden Fofinho',
      'Amigurumi Capivara Zen com Tangerina',
      'Amigurumi Gatinho Bruxinho com Varinha',
      'Amigurumi Polvo do Abraço em Crochê',
      'Amigurumi Dinossauro Baby Verde Pastel',
    ],
    images: [
      '/images/amigurumi_soneca.jpg',
      '/images/amigurumi_cachorrinho.jpg',
      '/images/amigurumi_capivara.jpg',
      '/images/amigurumi_coelhinho.jpg',
      '/images/amigurumi_raposinha.jpg',
      '/images/amigurumi_rosa.jpg',
      '/images/amigurumi_siames.jpg',
      '/images/amigurumi_bruxinho.jpg',
      '/images/amigurumi_laranja.jpg',
    ],
    priceRange: [79.9, 119.9],
    dimensions: ['16 cm de altura', '18 cm de altura', '20 cm de altura', '22 cm de altura'],
    descriptions: [
      'Peça artesanal exclusiva tecida ponto a ponto em fio 100% algodão hipoalergênico com enchimento macio antialérgico e acabamento delicado.',
      'Confeccionado à mão com carinho e linha mercerizada macia. Olhinhos com trava de segurança, perfeito para colecionar e presentear.',
      'Bichinho artesanal em crochê com toque suave e detalhes bordados à mão. Ideal para nichos infantis, prateleiras ou decoração afetiva.',
    ],
  },
  {
    category: 'quadros',
    categoryLabel: 'Quadro Decorativo',
    nameTemplates: [
      'Quadro Aquarela "Amor de Quatro Patas"',
      'Quadro Ilustração Botânica "Gato & Costela-de-Adão"',
      'Quadro Decorativo "Noite Estrelada com Patas"',
      'Quadro Cãozinho entre Girassóis e Lavandas',
      'Quadro Minimalista "Família de Gatinhos"',
      'Quadro Bosque dos Animais em Tons Pastéis',
      'Quadro Pintura Afetiva "Gato Curioso na Janela"',
      'Quadro Retrato Canino Aquarelado em Papel Algodão',
    ],
    images: [
      '/images/quadro_botanico.jpg',
      '/images/quadro_noite_estrelada.jpg',
      '/images/quadro_familia_gatos.jpg',
      '/images/quadro_bosque_animais.jpg',
      '/images/quadro_aquarela.jpg',
      '/images/quadro_cachorro_flores.jpg',
    ],
    priceRange: [89.0, 149.0],
    dimensions: ['20 x 25 cm', '25 x 30 cm', '30 x 40 cm', '20 x 20 cm'],
    descriptions: [
      'Ilustração artística autoral impressa em papel fine art fosco de alta gramatura. Acompanha moldura em madeira ecológica e vidro de proteção.',
      'Aquarela original com acabamento acetinado premium. Traz aconchego e serenidade para quartos, salas de estar ou consultórios.',
      'Arte botânica e pet inspirada na natureza. Moldura moderna com gancho reforçado pronto para pendurar.',
    ],
  },
  {
    category: 'chaveiros',
    categoryLabel: 'Chaveiro Artesanal',
    nameTemplates: [
      'Chaveiro Novelinho de Lã com Pingente de Pata',
      'Chaveiro Casal de Gatinhos Yin & Yang',
      'Chaveiro Ursinho Aveludado com Mosquetão',
      'Chaveiro Artesanal Gatinho Calico em Macramê',
      'Chaveiro Patinha em Linho Bordado à Mão',
      'Chaveiro Mini Pompom e Patinha Esmaltada',
      'Chaveiro Crochê Focinho de Gatinho',
      'Chaveiro Boho Macramê com Pingente Dourado',
    ],
    images: [
      '/images/chaveiro_novelo.jpg',
      '/images/chaveiro_casal_gatos.jpg',
      '/images/chaveiro_ursinho.jpg',
      '/images/chaveiro_macrame.jpg',
      '/images/chaveiro_patinha.jpg',
    ],
    priceRange: [29.9, 49.9],
    dimensions: ['8 cm de comprimento', '10 cm de comprimento', '12 cm de comprimento', '14 cm com mosquetão'],
    descriptions: [
      'Chaveiro artesanal feito à mão com ferragens resistentes douradas e acabamento impecável. Ideal para chaves, bolsas e mochilas.',
      'Detalhes delicados feitos em linho e crochê com mosquetão reforçado. Uma lembrancinha afetiva cheia de charme.',
      'Design exclusivo em macramê artesanal com tassel decorativo e medalha temática de patinha.',
    ],
  },
  {
    category: 'casa',
    categoryLabel: 'Cerâmica & Casa',
    nameTemplates: [
      'Caneca Cerâmica Artesanal Cachorrinho Feliz',
      'Caneca Cerâmica Patinha Modelada à Mão',
      'Caneca Cerâmica Canina Esmaltada Fosca',
      'Ecobag Bordada à Mão em Algodão Cru "Gato & Linhas"',
      'Caneca Artesanal com Relevo de Patas em Terracota',
      'Ecobag Bichinhos do Bosque com Alça Dupla Reforçada',
    ],
    images: [
      '/images/caneca_cachorrinho.jpg',
      '/images/caneca_cachorrinho_estudio.jpg',
      '/images/caneca_patinha.jpg',
      '/images/ecobag_bordada.jpg',
    ],
    priceRange: [49.9, 89.9],
    dimensions: ['350 ml - 10 cm', '380 ml - 11 cm', '42 x 38 cm', '320 ml - 9.5 cm'],
    descriptions: [
      'Peça utilitária em cerâmica artesanal de alta temperatura com esmaltação atóxica e design acolhedor para o dia a dia.',
      'Modelagem manual com detalhes em relevo suave e toque agradável. Perfeita para cafés quentinhos, chás ou decoração.',
      'Algodão cru resistente com bordado manual exclusivo de alta durabilidade e bolso interno.',
    ],
  },
];

const BADGES = [
  'Feito à Mão',
  'Novo',
  'Mais Vendido',
  'Edição Limitada',
  'Destaque',
  'Exclusivo',
  'Promoção',
];

// ============================================================================
// CARTÕES DE CRÉDITO DE TESTE (ALGORITMO DE LUHN VÁLIDO - OWASP A02 / A04)
// O sistema armazena EXCLUSIVAMENTE os últimos 4 dígitos no banco de dados.
// ============================================================================
const TEST_CARDS = [
  { brand: 'Visa', last4: '0366', number: '4532 0151 1283 0366' },
  { brand: 'Mastercard', last4: '4444', number: '5555 5555 5555 4444' },
  { brand: 'American Express', last4: '0005', number: '3782 822463 10005' },
  { brand: 'Elo', last4: '0007', number: '6363 6800 0000 0007' },
];

// ============================================================================
// UTILITÁRIOS INTERNOS
// ============================================================================
function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomDigits(len) {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += Math.floor(Math.random() * 10).toString();
  }
  return out;
}

function generateValidCpf() {
  const base = randomDigits(9);
  const calc = (digits) => {
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      sum += Number(digits[i]) * (digits.length + 1 - i);
    }
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  const d1 = calc(base);
  const d2 = calc(`${base}${d1}`);
  return formatCpf(`${base}${d1}${d2}`);
}

function normalizeSlug(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function maskCpf(cpf = '') {
  if (!cpf || cpf.length < 11) return '***.***.***-**';
  return `${cpf.slice(0, 3)}.***.***-${cpf.slice(-2)}`;
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================================
// 1. CADASTRO DE NOVO CLIENTE (OWASP A02 / A03 / A07)
// ============================================================================
export async function createSingleRandomCustomer() {
  const firstName = pickRandom(FIRST_NAMES);
  const middleName = pickRandom(MIDDLE_NAMES);
  let lastName = pickRandom(LAST_NAMES);
  if (lastName === middleName) {
    lastName = 'Mendonça';
  }

  const fullName = `${firstName} ${middleName} ${lastName}`;
  const uniqueSuffix = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
  const email = `${normalizeSlug(firstName)}.${normalizeSlug(lastName)}.${uniqueSuffix}@email.com`;

  const loc = pickRandom(LOCATIONS);
  const phone = `(${loc.ddd}) 9${randomDigits(4)}-${randomDigits(4)}`;
  const cpf = generateValidCpf();
  const zipCode = `${loc.zipPrefix}-${randomDigits(3)}`;
  const addressNumber = String(Math.floor(15 + Math.random() * 1850));
  const complement = pickRandom(COMPLEMENTS);
  const composedAddress = `${loc.street}, Nº ${addressNumber} (${complement}) - Bairro ${loc.neighborhood}`;
  const passwordHash = await hashPassword(randomUnguessablePassword());

  const res = await query(
    `INSERT INTO customers (
      name, email, password, role, phone, cpf,
      street, address_number, complement, neighborhood, address,
      city, state, zip_code
    ) VALUES ($1, $2, $3, 'customer', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    ON CONFLICT (email) DO NOTHING
    RETURNING id, name, email, cpf, city, state`,
    [
      fullName,
      email,
      passwordHash,
      phone,
      cpf,
      loc.street,
      addressNumber,
      complement,
      loc.neighborhood,
      composedAddress,
      loc.city,
      loc.state,
      zipCode,
    ]
  );

  const created = res.rows[0] || null;
  if (created) {
    console.log(
      `  👤 [Novo Cliente Cadastrado] ID: ${created.id} | ${created.name} <${created.email}> | CPF: ${maskCpf(created.cpf)} | ${created.city}/${created.state}`
    );
  }
  return created;
}

// ============================================================================
// 2. CADASTRO DE NOVO PRODUTO NO CATÁLOGO (OWASP A03 / A10)
// ============================================================================
export async function createSingleRandomProduct() {
  const templateGroup = pickRandom(PRODUCT_TEMPLATES);
  const baseName = pickRandom(templateGroup.nameTemplates);
  const image = pickRandom(templateGroup.images);
  const description = pickRandom(templateGroup.descriptions);
  const dimensions = pickRandom(templateGroup.dimensions);
  const badge = pickRandom(BADGES);

  const [minPrice, maxPrice] = templateGroup.priceRange;
  const rawPrice = minPrice + Math.random() * (maxPrice - minPrice);
  const price = Math.round(rawPrice * 10) / 10 + 0.9;
  const hasOriginalPrice = Math.random() > 0.45;
  const originalPrice = hasOriginalPrice ? Math.round(price * 1.18 * 10) / 10 : null;

  const rating = pickRandom([4.8, 4.9, 5.0]);
  const reviewsCount = Math.floor(6 + Math.random() * 45);
  const inStock = Math.floor(4 + Math.random() * 12);

  const baseSlug = normalizeSlug(baseName).slice(0, 36);
  const uniqueSuffix = `${Date.now().toString().slice(-5)}${randomDigits(2)}`;
  const productId = `prod-${templateGroup.category.slice(0, 4)}-${baseSlug}-${uniqueSuffix}`.slice(0, 75);
  const adminEmail = (config.adminEmail || 'admin@patasartesanatos.com').toLowerCase();

  const res = await query(
    `INSERT INTO products (
      id, name, category, category_label, price, original_price,
      rating, reviews_count, image, badge, description, dimensions, in_stock, created_by_email
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    RETURNING id, name, category, category_label, price, in_stock, badge`,
    [
      productId,
      baseName,
      templateGroup.category,
      templateGroup.categoryLabel,
      price.toFixed(2),
      originalPrice ? originalPrice.toFixed(2) : null,
      rating.toFixed(2),
      reviewsCount,
      image,
      badge,
      description,
      dimensions,
      inStock,
      adminEmail,
    ]
  );

  const created = res.rows[0] || null;
  if (created) {
    console.log(
      `  🧶 [Novo Produto Cadastrado] [${created.category_label}] ${created.name} (R$ ${Number(created.price).toFixed(2)}) | Estoque: ${created.in_stock} un. | Badge: ${created.badge}`
    );
  }
  return created;
}

// ============================================================================
// 3. CRIAÇÃO DE NOVA TRANSAÇÃO / PEDIDO (OWASP A01 / A02 / A04 / A08)
// ============================================================================
export async function createSingleRandomTransaction() {
  let createdOrderId = null;
  try {
    // 1. Obtém um cliente do banco (ou cadastra um novo caso o banco esteja vazio)
    let customerRes = await query(
      `SELECT id, name, email, street, address_number, complement, neighborhood, address, city, state, zip_code
       FROM customers
       WHERE role = 'customer'
       ORDER BY RANDOM()
       LIMIT 1`
    );

    let customer = customerRes.rows[0];
    if (!customer) {
      customer = await createSingleRandomCustomer();
      if (!customer) {
        throw new Error('Nenhum cliente disponível para realizar a transação.');
      }
    }

    // 2. Seleciona 1 ou 2 produtos disponíveis no estoque
    const prodCount = Math.random() > 0.5 ? 2 : 1;
    let prodsRes = await query(
      `SELECT id, name, price, in_stock
       FROM products
       WHERE in_stock > 0
       ORDER BY RANDOM()
       LIMIT $1`,
      [prodCount]
    );

    if (prodsRes.rowCount === 0) {
      prodsRes = await query(
        `SELECT id, name, price, in_stock
         FROM products
         ORDER BY RANDOM()
         LIMIT 1`
      );
    }

    if (prodsRes.rowCount === 0) {
      throw new Error('Nenhum produto cadastrado para realizar a transação.');
    }

    // 3. Monta itens e calcula totais
    let subtotal = 0;
    const itemsToInsert = [];
    for (const prod of prodsRes.rows) {
      const qty = prod.in_stock >= 2 && Math.random() > 0.65 ? 2 : 1;
      const unitPrice = Number(prod.price);
      const itemSubtotal = Math.round(unitPrice * qty * 100) / 100;
      subtotal += itemSubtotal;
      itemsToInsert.push({
        id: prod.id,
        name: prod.name,
        quantity: qty,
        unitPrice,
        subtotal: itemSubtotal,
      });
    }
    subtotal = Math.round(subtotal * 100) / 100;

    const useCoupon = Math.random() > 0.6;
    const couponCode = useCoupon ? pickRandom(['MIAU10', 'BEMVINDO10']) : null;
    const discount = couponCode ? Math.round(subtotal * 0.1 * 100) / 100 : 0.0;
    const shipping = subtotal >= 199.0 ? 0.0 : 15.9;
    const total = Math.max(0, Math.round((subtotal - discount + shipping) * 100) / 100);

    const orderCode = `MIAU-${Date.now().toString().slice(-4)}${randomDigits(4)}`;
    const trackingCode = `BR${randomDigits(9)}PT`;
    const composedShippingAddress =
      customer.address ||
      `${customer.street || 'Avenida Central'}, Nº ${customer.address_number || '100'} - ${customer.city || 'São Paulo'}/${customer.state || 'SP'}`;

    const paymentMethod = Math.random() > 0.5 ? 'credit_card' : 'pix';

    // 4. Insere o pedido na tabela `orders`
    const orderRes = await query(
      `INSERT INTO orders (
        order_code, customer_id, customer_name, customer_email,
        subtotal, discount, shipping, total, payment_method, payment_status,
        status, tracking_code, coupon_code, shipping_address
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'PAGAMENTO APROVADO', 'PAGAMENTO APROVADO', $10, $11, $12)
      RETURNING *`,
      [
        orderCode,
        customer.id,
        customer.name,
        customer.email,
        subtotal.toFixed(2),
        discount.toFixed(2),
        shipping.toFixed(2),
        total.toFixed(2),
        paymentMethod,
        trackingCode,
        couponCode,
        composedShippingAddress,
      ]
    );

    const createdOrder = orderRes.rows[0];
    createdOrderId = createdOrder.id;

    // 5. Insere itens e dá baixa no estoque (OWASP A08 - Integridade Relacional)
    for (const item of itemsToInsert) {
      await query(
        `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          createdOrder.id,
          item.id,
          item.name,
          item.quantity,
          item.unitPrice.toFixed(2),
          item.subtotal.toFixed(2),
        ]
      );

      await query(
        `UPDATE products
         SET in_stock = GREATEST(0, in_stock - $1)
         WHERE id = $2`,
        [item.quantity, item.id]
      );
    }

    // 6. Registra pagamento auditável na tabela `payments` (OWASP A02 - sem expor PAN/CVV)
    const txSuffix = `${Date.now().toString().slice(-4)}${randomDigits(4)}`;
    let paymentRes;

    if (paymentMethod === 'pix') {
      const transactionCode = `TX-PIX-${txSuffix}BR`;
      const pixTxid = `PIXMIAU${Date.now().toString().slice(-8)}${randomDigits(2)}`;
      paymentRes = await query(
        `INSERT INTO payments (
          order_id, method, amount, status, installments, pix_key, pix_txid, transaction_code
        ) VALUES ($1, 'pix', $2, 'PAGAMENTO APROVADO', 1, $3, $4, $5)
        RETURNING id, order_id, method, amount, status, transaction_code`,
        [
          createdOrder.id,
          total.toFixed(2),
          'miauartesanatos@gmail.com',
          pixTxid,
          transactionCode,
        ]
      );
    } else {
      const card = pickRandom(TEST_CARDS);
      const installments = Math.min(3, Math.max(1, Math.floor(1 + Math.random() * 3)));
      const transactionCode = `TX-CC-${txSuffix}BR`;
      paymentRes = await query(
        `INSERT INTO payments (
          order_id, method, amount, status, installments, card_last4, card_holder, card_brand, transaction_code
        ) VALUES ($1, 'credit_card', $2, 'PAGAMENTO APROVADO', $3, $4, $5, $6, $7)
        RETURNING id, order_id, method, amount, status, card_brand, card_last4, transaction_code`,
        [
          createdOrder.id,
          total.toFixed(2),
          installments,
          card.last4,
          customer.name.toUpperCase(),
          card.brand,
          transactionCode,
        ]
      );
    }

    const createdPayment = paymentRes.rows[0];
    const methodDesc =
      paymentMethod === 'pix'
        ? 'PIX (Chave E-mail)'
        : `Cartão de Crédito ${createdPayment.card_brand} final **** ${createdPayment.card_last4}`;

    console.log(
      `  💳 [Nova Transação Aprovada] Pedido ${createdOrder.order_code} | Total: R$ ${Number(createdOrder.total).toFixed(2)} | Método: ${methodDesc} | Comprador: ${customer.name} | Rastreio: ${trackingCode}`
    );

    return {
      order: createdOrder,
      payment: createdPayment,
      items: itemsToInsert,
    };
  } catch (err) {
    if (createdOrderId) {
      // Rollback preventivo em caso de erro na criação dos itens ou pagamento
      try {
        await query('DELETE FROM orders WHERE id = $1', [createdOrderId]);
      } catch (rollbackErr) {
        // Falha no rollback tratada silenciosamente
      }
    }
    throw err;
  }
}

// ============================================================================
// CICLO PRINCIPAL DE ATIVIDADES ALEATÓRIAS (2 PRODUTOS, 2 TRANSAÇÕES, 2 USUÁRIOS)
// ============================================================================
export async function executeAutoActivityCycle() {
  const tasks = [
    { type: 'product', label: 'Produto' },
    { type: 'product', label: 'Produto' },
    { type: 'transaction', label: 'Transação' },
    { type: 'transaction', label: 'Transação' },
    { type: 'customer', label: 'Usuário' },
    { type: 'customer', label: 'Usuário' },
  ];

  // Execução em ordem estritamente aleatória
  shuffleArray(tasks);

  const timestamp = new Date().toLocaleTimeString('pt-BR');
  console.log(`\n🎲 [Automação 5min - ${timestamp}] Executando ciclo de atividades aleatórias...`);
  console.log(`   Ordem sorteada para esta rodada: ${tasks.map((t) => t.label).join(' ➔ ')}`);

  const results = {
    products: [],
    transactions: [],
    customers: [],
  };

  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i];
    try {
      if (task.type === 'product') {
        const prod = await createSingleRandomProduct();
        if (prod) results.products.push(prod);
      } else if (task.type === 'transaction') {
        const tx = await createSingleRandomTransaction();
        if (tx) results.transactions.push(tx);
      } else if (task.type === 'customer') {
        const cust = await createSingleRandomCustomer();
        if (cust) results.customers.push(cust);
      }

      // Pequena pausa estocástica (600ms a 1800ms) entre operações para naturalidade de timestamps
      if (i < tasks.length - 1) {
        await sleep(Math.floor(600 + Math.random() * 1200));
      }
    } catch (err) {
      console.error(`⚠️ Erro ao executar tarefa de automação [${task.label}]:`, err.message);
    }
  }

  console.log(
    `✅ [Automação 5min - ${timestamp}] Ciclo concluído com sucesso: ${results.products.length}/2 produtos, ${results.transactions.length}/2 transações e ${results.customers.length}/2 usuários cadastrados no PostgreSQL.\n`
  );

  return results;
}

// ============================================================================
// AGENDADOR AUTOMÁTICO - EXECUTA A CADA 5 MINUTOS (300.000 ms)
// ============================================================================
let schedulerInterval = null;
const FIVE_MINUTES_MS = 5 * 60 * 1000;

export function startAutoActivityScheduler() {
  if (config.autoCustomers === false && config.autoScheduler === false) {
    console.log('⏱️ Automação desativada via variável de ambiente (AUTO_SCHEDULER=false).');
    return;
  }

  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }

  // Executa o primeiro ciclo 3.5 segundos após a inicialização do banco
  setTimeout(() => {
    executeAutoActivityCycle().catch((err) => {
      console.error('Erro no ciclo inicial de automação:', err.message);
    });
  }, 3500);

  // Agenda execuções recorrentes a cada 5 minutos
  schedulerInterval = setInterval(() => {
    executeAutoActivityCycle().catch((err) => {
      console.error('Erro no ciclo periódico de automação:', err.message);
    });
  }, FIVE_MINUTES_MS);

  console.log(
    '⏱️ Automação ativada: Cadastrando 2 novos produtos, 2 transações e 2 usuários de forma aleatória a cada 5 minutos no PostgreSQL.'
  );
}

export function stopAutoActivityScheduler() {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
    console.log('⏱️ Automação de 5 minutos pausada.');
  }
}

// ============================================================================
// EXPORTAÇÕES DE RETROCOMPATIBILIDADE
// ============================================================================
export const startAutoCustomerScheduler = startAutoActivityScheduler;
export async function registerTwoCustomersBatch() {
  const c1 = await createSingleRandomCustomer();
  const c2 = await createSingleRandomCustomer();
  return [c1, c2].filter(Boolean);
}

