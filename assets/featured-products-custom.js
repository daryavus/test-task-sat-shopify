/**
 * @typedef {Object} ProductVariant
 * @property {string} id
 * @property {{amount: string, currencyCode: string}} price
 * @property {{amount: string}} [compareAtPrice]
 */

/**
 * @typedef {Object} ProductImage
 * @property {string} url
 * @property {string|null} altText
 */

/**
 * @typedef {Object} Product
 * @property {string} id
 * @property {string} title
 * @property {string} handle
 * @property {{edges: Array<{node: ProductImage}>}} images
 * @property {{edges: Array<{node: ProductVariant}>}} variants
 */

/**
 * @typedef {Object} Collection
 * @property {string} id
 * @property {string} title
 * @property {string} handle
 */

/**
 * @typedef {Object} GraphQLResponse
 * @property {Object} data
 * @property {Array<{message: string}>} [errors]
 */

class FeaturedProductsCustom {
  constructor(section) {
    this.section = section;
    this.collectionSelect = section.querySelector('[data-collection-select]');
    this.productsGrid = section.querySelector('[data-products-grid]');
    this.limit = parseInt(section.dataset.productsLimit) || 8;
    this.showBadge = section.dataset.showBadge === 'true';
    this.abortController = null;

    this.init();
  }

  init() {
    if (this.collectionSelect) {
      this.loadCollections();
      this.collectionSelect.addEventListener('change', () => this.loadProducts());
    }
    this.loadProducts();
  }

  async loadCollections() {
    const query = `
      {
        collections(first: 20) {
          edges {
            node {
              id
              title
              handle
            }
          }
        }
      }
    `;

    try {
      const data = await this.fetchGraphQL(query);
      const collections = data.collections.edges;

      collections.forEach(({ node }) => {
        const option = document.createElement('option');
        option.value = node.id;
        option.textContent = node.title;
        this.collectionSelect.appendChild(option);
      });
    } catch (error) {
      console.error('Error loading collections:', error);
    }
  }

  async loadProducts() {
    // Cancel previous request
    if (this.abortController) {
      this.abortController.abort();
    }
    this.abortController = new AbortController();

    const collectionId = this.collectionSelect.value;

    const query = `
      {
        ${collectionId ? 
          `collection(id: "${collectionId}") {
            products(first: ${this.limit}) {
              edges {
                node {
                  id
                  title
                  handle
                  images(first: 1) {
                    edges {
                      node {
                        url
                        altText
                      }
                    }
                  }
                  variants(first: 1) {
                    edges {
                      node {
                        id
                        price {
                          amount
                          currencyCode
                        }
                        compareAtPrice {
                          amount
                        }
                      }
                    }
                  }
                }
              }
            }
          }` :
          `products(first: ${this.limit}) {
            edges {
              node {
                id
                title
                handle
                images(first: 1) {
                  edges {
                    node {
                      url
                      altText
                    }
                  }
                }
                variants(first: 1) {
                  edges {
                    node {
                      id
                      price {
                        amount
                        currencyCode
                      }
                      compareAtPrice {
                        amount
                      }
                    }
                  }
                }
              }
            }
          }`
        }
      }
    `;

    try {
      const data = await this.fetchGraphQL(query, this.abortController.signal);

      if (collectionId) {
        this.renderProducts(data.collection.products.edges);
      } else {
        this.renderProducts(data.products.edges);
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        console.error('Error loading products:', error);
        this.productsGrid.innerHTML = '<p>Error loading products. Please try again.</p>';
      }
    }
  }

  renderProducts(products) {
    if (!products || !products.length) {
      this.productsGrid.innerHTML = '<p>No products found in this collection.</p>';
      return;
    }

    // Get currency from first product
    const firstVariant = products[0]?.node?.variants?.edges[0]?.node;
    const currencyCode = firstVariant?.price?.currencyCode || 'USD';
    
    const formatter = new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

    const html = products.map(({ node: product }) => {
      const image = product.images.edges[0]?.node;
      const variant = product.variants.edges[0]?.node;
      const price = variant?.price?.amount ? parseFloat(variant.price.amount) : 0;
      const compareAtPrice = variant?.compareAtPrice?.amount ? parseFloat(variant.compareAtPrice.amount) : null;
      const discount = compareAtPrice
        ? Math.round((1 - price / compareAtPrice) * 100)
        : null;

      return `
        <div class="product-card">
          <div class="product-card__image">
            ${image
              ? `<img src="${image.url}" alt="${image.altText || product.title}">`
              : '<div class="no-image">No image</div>'
            }
            ${this.showBadge && discount
              ? `<span class="product-card__badge">-${discount}%</span>`
              : ''
            }
          </div>
          <div class="product-card__info">
            <h3>${this.escapeHtml(product.title)}</h3>
            <div class="product-card__price">
              <span class="price">${formatter.format(price)}</span>
              ${compareAtPrice
                ? `<span class="compare-at-price">${formatter.format(compareAtPrice)}</span>`
                : ''
              }
            </div>
            <button 
              class="add-to-cart" 
              data-variant-id="${variant.id.split('/').pop()}"
            >
              Add to Cart
            </button>
          </div>
        </div>
      `;
    }).join('');

    this.productsGrid.innerHTML = html;

    this.productsGrid.querySelectorAll('.add-to-cart').forEach(button => {
      button.addEventListener('click', (e) => this.addToCart(e));
    });
  }

  escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async addToCart(event) {
    const button = event.currentTarget;
    const variantId = button.dataset.variantId;
    const originalText = button.textContent;

    button.textContent = 'Adding...';
    button.disabled = true;

    try {
      const response = await fetch('/cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [{ id: variantId, quantity: 1 }] })
      });

      if (!response.ok) throw new Error('Add failed');

      const sections = await fetch(
        '/?sections=cart-drawer,cart-icon-bubble'
      ).then(res => res.json());

      const drawer = document.querySelector('cart-drawer');
      if (drawer && sections['cart-drawer']) {
        drawer.innerHTML = this.getSectionInnerHTML(
          sections['cart-drawer'],
          '.drawer__inner'
        );
      }

      const bubble = document.querySelector('#cart-icon-bubble');
      if (bubble && sections['cart-icon-bubble']) {
        bubble.innerHTML = this.getSectionInnerHTML(
          sections['cart-icon-bubble'],
          '.shopify-section'
        );
      }

      if (drawer && typeof drawer.open === 'function') {
        drawer.open();
      }

      button.textContent = 'Added ✓';
    } catch (error) {
      console.error('Cart error:', error);
      button.textContent = 'Error!';
    }

    setTimeout(() => {
      button.textContent = originalText;
      button.disabled = false;
    }, 2000);
  }

  getSectionInnerHTML(html, selector) {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const element = doc.querySelector(selector);
      return element ? element.innerHTML : '';
    } catch (error) {
      console.error('Error parsing HTML:', error);
      return '';
    }
  }

  async fetchGraphQL(query, signal) {
    const token = this.section.dataset.storefrontToken;
    if (!token) {
      throw new Error('Storefront API token not configured');
    }

    const response = await fetch('/api/2024-01/graphql.json', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': token
      },
      body: JSON.stringify({ query }),
      signal
    });

    const { data, errors } = await response.json();
    if (errors) throw new Error(errors[0].message);
    return data;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.featured-products-custom').forEach(section => {
    new FeaturedProductsCustom(section);
  });
});