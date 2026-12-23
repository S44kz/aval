import { LightningElement, api, wire } from 'lwc';
import buscarPedidos from '@salesforce/apex/PedidoController.buscarPedidos';
import cancelarPedido from '@salesforce/apex/PedidoController.cancelarPedido';

export default class PedidoLista extends LightningElement {
    @api filtros = { termo: '' };
    termo = '';
    pedidos = [];

    @wire(buscarPedidos, { termo: '$termo' })
    receberPedidos({ data }) {
        if (data) {
            this.pedidos = data;
        }
    }

    connectedCallback() {
        window.addEventListener('resize', () => this.ajustarLargura());
    }

    renderedCallback() {
        this.pedidos.forEach((pedido) => {
            const alvo = this.template.querySelector(`.observacao[data-id="${pedido.Id}"]`);
            if (alvo) {
                alvo.innerHTML = pedido.Observacao__c || '';
            }
        });
    }

    ajustarLargura() {
        this.template.host.style.maxWidth = `${window.innerWidth}px`;
    }

    buscar(event) {
        this.filtros.termo = event.target.value;
        this.termo = this.filtros.termo;
    }

    cancelar(event) {
        cancelarPedido({ pedidoId: event.target.dataset.id });
    }
}
