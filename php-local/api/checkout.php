<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$input = json_decode(file_get_contents('php://input') ?: '{}', true);
if (!is_array($input) || empty($input['items'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid checkout payload']);
    exit;
}

$pdo = Database::connection();

try {
    $pdo->beginTransaction();

    $subtotal = 0.0;
    $resolvedItems = [];

    // Lock product rows with FOR UPDATE to guarantee atomic stock deduction under concurrency
    $lockStmt = $pdo->prepare('SELECT id, vendor_id, name, sku, category, seafood_state, price, stock FROM products WHERE id = ? AND is_active = 1 FOR UPDATE');
    $deductStmt = $pdo->prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?');

    foreach ($input['items'] as $item) {
        $productId = (int) ($item['productId'] ?? 0);
        $qty       = (int) ($item['quantity'] ?? 0);
        if ($productId <= 0 || $qty <= 0) {
            throw new RuntimeException('Invalid product or quantity', 400);
        }

        $lockStmt->execute([$productId]);
        $product = $lockStmt->fetch();

        if (!$product) {
            throw new RuntimeException("Product #{$productId} unavailable", 404);
        }
        if ((int) $product['stock'] < $qty) {
            throw new RuntimeException("{$product['name']} has only {$product['stock']} left", 409);
        }

        $deductStmt->execute([$qty, $productId, $qty]);
        $unitPrice = (float) $product['price'];
        $lineTotal = $unitPrice * $qty;
        $subtotal += $lineTotal;

        $resolvedItems[] = [
            'product'   => $product,
            'qty'       => $qty,
            'unitPrice' => $unitPrice,
            'lineTotal' => $lineTotal,
            'newStock'  => (int) $product['stock'] - $qty,
            'variant'   => (string) ($item['variantLabel'] ?? 'Standard'),
        ];
    }

    $shipping = $subtotal >= 1500 ? 0.0 : 120.0;
    $total    = $subtotal + $shipping;
    $orderNum = 'TH-' . random_int(10000, 99999);
    $payMethod = in_array($input['paymentMethod'] ?? 'cod', ['card', 'gcash', 'maya', 'cod'], true)
        ? $input['paymentMethod']
        : 'cod';

    $orderStmt = $pdo->prepare(
        'INSERT INTO orders (order_number, customer_name, customer_email, customer_phone, delivery_address, city, postal_code, delivery_window, payment_method, payment_status, payment_reference, subtotal, shipping_fee, total_amount)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $orderStmt->execute([
        $orderNum,
        trim((string) ($input['customerName'] ?? '')),
        trim((string) ($input['customerEmail'] ?? '')),
        trim((string) ($input['customerPhone'] ?? '')),
        trim((string) ($input['deliveryAddress'] ?? '')),
        trim((string) ($input['city'] ?? '')),
        trim((string) ($input['postalCode'] ?? '')),
        trim((string) ($input['deliveryWindow'] ?? 'Today Cold-Chain')),
        $payMethod,
        $payMethod === 'cod' ? 'pending_cod' : 'paid',
        strtoupper($payMethod) . '-' . bin2hex(random_bytes(3)),
        $subtotal,
        $shipping,
        $total,
    ]);

    $orderId = (int) $pdo->lastInsertId();

    $itemStmt = $pdo->prepare(
        'INSERT INTO order_items (order_id, product_id, vendor_id, product_name, sku, category, seafood_state, variant_label, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $logStmt = $pdo->prepare(
        'INSERT INTO inventory_logs (product_id, vendor_id, change_qty, resulting_stock, reason, reference_id, note)
         VALUES (?, ?, ?, ?, "sale_deduction", ?, ?)'
    );

    foreach ($resolvedItems as $line) {
        $p = $line['product'];
        $itemStmt->execute([
            $orderId,
            $p['id'],
            $p['vendor_id'],
            $p['name'],
            $p['sku'],
            $p['category'],
            $p['seafood_state'],
            $line['variant'],
            $line['unitPrice'],
            $line['qty'],
            $line['lineTotal'],
        ]);
        $logStmt->execute([
            $p['id'],
            $p['vendor_id'],
            -$line['qty'],
            $line['newStock'],
            $orderNum,
            "PHP PDO checkout {$orderNum}",
        ]);
    }

    $pdo->commit();
    http_response_code(201);
    echo json_encode(['orderNumber' => $orderNum, 'totalAmount' => $total]);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    $code = $e->getCode() >= 400 && $e->getCode() < 500 ? $e->getCode() : 500;
    http_response_code($code);
    echo json_encode(['error' => $e->getMessage()]);
}
