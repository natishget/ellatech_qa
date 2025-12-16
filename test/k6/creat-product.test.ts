import http from 'k6/http';
import { check, sleep } from 'k6';

export let options = {
    vus: 10,
    duration: '30s',
};

export default function () {
    // Nest controllers are mounted at /products (no global prefix)
    const url = 'http://localhost:4000/products';
    const payload = JSON.stringify({
        name: `Product_${Date.now()}_${Math.random().toString(16).slice(2)}`,
        price: Number((Math.random() * 100).toFixed(2)),
        quantity: Math.floor(Math.random() * 10) + 1,
        status: Math.random() % 2 === 0 ? 'FOR_SALE' : 'OUT_OF_STOCK',
    });

    const params = {
        headers: {
            'Content-Type': 'application/json',
        },
    };

    const res = http.request('POST', url, payload, params);
    const body = res.json();

    check(res, {
        'is status 201': (r) => r.status === 201,
        'response has product id': () => !!body && (body as any).data?.id !== undefined,
    });

    sleep(1);
}