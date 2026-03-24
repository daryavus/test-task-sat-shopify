class FeaturedProductsCustom {
  constructor(section) {
    this.section = section;
    this.collectionSelect = section.querySelector('[data-collection-select]');
    this.productsGrid = section.querySelector('[data-products-grid]');
    this.limit = parseInt(section.dataset.productsLimit) || 8;
    this.showBadge = section.dataset.showBadge === 'true';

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
    const collectionId = this.collectionSelect.value;

    let query;

    if (collectionId) {
      query = `
      {
        collection(id: "${collectionId}") {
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
        }
      }
    `;
    } else {
      query = `
      {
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
      }
    `;
    }

    try {
      const data = await this.fetchGraphQL(query);

      if (collectionId) {
        this.renderProducts(data.collection.products.edges);
      } else {
        this.renderProducts(data.products.edges);
      }
    } catch (error) {
      console.error(error);
      this.productsGrid.innerHTML = '<p>Error loading products.</p>';
    }
  }

  renderProducts(products) {
    if (!products.length) {
      this.productsGrid.innerHTML = '<p>No products found.</p>';
      return;
    }

    const html = products.map(({ node: product }) => {
      const image = product.images.edges[0]?.node;
      const variant = product.variants.edges[0]?.node;
      const price = variant?.price?.amount || '0';
      const compareAtPrice = variant?.compareAtPrice?.amount;
      const discount = compareAtPrice
        ? Math.round((1 - price / compareAtPrice) * 100)
        : null;

      return `
        <div class="product-card">
          <div class="product-card__image">
            ${
              image
                ? `<img src="${image.url}" alt="${image.altText || product.title}">`
                : '<div class="no-image">No image</div>'
            }
            ${
              this.showBadge && discount
                ? `<span class="product-card__badge">-${discount}%</span>`
                : ''
            }
          </div>
          <div class="product-card__info">
            <h3>${product.title}</h3>
            <div class="product-card__price">
              <span class="price">$${price}</span>
              ${
                compareAtPrice
                  ? `<span class="compare-at-price">$${compareAtPrice}</span>`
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
    return new DOMParser()
      .parseFromString(html, 'text/html')
      .querySelector(selector).innerHTML;
  }

  async fetchGraphQL(query) {
    const response = await fetch('/api/2024-01/graphql.json', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': '6a26f3ea59b22c8bd2948b91c60eb299'
      },
      body: JSON.stringify({ query })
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