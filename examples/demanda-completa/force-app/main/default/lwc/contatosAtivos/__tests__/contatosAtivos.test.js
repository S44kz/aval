import { createElement } from 'lwc';
import ContatosAtivos from 'c/contatosAtivos';
import { refreshApex } from '@salesforce/apex';
import LightningConfirm from 'lightning/confirm';
import { ShowToastEventName } from 'lightning/platformShowToastEvent';
import { notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import getContatosAtivos from '@salesforce/apex/ContatosAtivosController.getContatosAtivos';
import inativarContato from '@salesforce/apex/ContatosAtivosController.inativarContato';

jest.mock(
    '@salesforce/apex/ContatosAtivosController.getContatosAtivos',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock('@salesforce/apex/ContatosAtivosController.inativarContato', () => ({ default: jest.fn() }), {
    virtual: true
});
jest.mock('@salesforce/apex', () => ({ refreshApex: jest.fn() }), { virtual: true });
jest.mock('lightning/confirm', () => ({ __esModule: true, default: { open: jest.fn() } }), { virtual: true });
jest.mock('lightning/uiRecordApi', () => ({ notifyRecordUpdateAvailable: jest.fn() }), { virtual: true });

// Só as labels com marcador precisam de texto; as demais usam o nome, padrão do sfdx-lwc-jest.
jest.mock('@salesforce/label/c.ContatosAtivos_BotaoInativarContato', () => ({ default: 'Inativar {0}' }), {
    virtual: true
});
jest.mock('@salesforce/label/c.ContatosAtivos_ConfirmacaoMensagem', () => ({ default: 'Deseja inativar {0}?' }), {
    virtual: true
});
jest.mock('@salesforce/label/c.ContatosAtivos_Sucesso', () => ({ default: '{0} foi inativado.' }), {
    virtual: true
});
jest.mock('@salesforce/label/c.ContatosAtivos_PaginaInfo', () => ({ default: 'Página {0} de {1} ({2} contatos)' }), {
    virtual: true
});
jest.mock('@salesforce/label/c.ContatosAtivos_ErroLeitura', () => ({ default: 'Erro de leitura' }), {
    virtual: true
});
jest.mock('@salesforce/label/c.ContatosAtivos_ErroGravacao', () => ({ default: 'Erro de gravação' }), {
    virtual: true
});

const CONTA_A = '001000000000001AAA';
const CONTA_B = '001000000000002AAA';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const gerarContatos = (quantidade) =>
    Array.from({ length: quantidade }, (_, i) => {
        const numero = String(i + 1).padStart(4, '0');
        return {
            id: `003${numero}`,
            nome: `Contato ${numero}`,
            cargo: 'Analista',
            email: `contato${numero}@example.com`
        };
    });

const resposta = (contatos, extras = {}) => ({
    contatos,
    podeInativar: true,
    limiteExcedido: false,
    ...extras
});

const buscar = (element, id) => element.shadowRoot.querySelector(`[data-id="${id}"]`);
const tabela = (element) => element.shadowRoot.querySelector('lightning-datatable');
const idsNaTabela = (element) => tabela(element).data.map((linha) => linha.id);

const clicarInativar = (element, row) =>
    tabela(element).dispatchEvent(new CustomEvent('rowaction', { detail: { action: { name: 'inativar' }, row } }));

const clicar = async (element, id) => {
    buscar(element, id).click();
    await flush();
};

async function criar(dados) {
    const element = createElement('c-contatos-ativos', { is: ContatosAtivos });
    element.recordId = CONTA_A;
    const toast = jest.fn();
    element.addEventListener(ShowToastEventName, (evento) => toast(evento.detail));
    document.body.appendChild(element);
    if (dados) {
        getContatosAtivos.emit(dados);
    }
    await flush();
    return { element, toast };
}

describe('c-contatos-ativos', () => {
    beforeEach(() => {
        LightningConfirm.open.mockResolvedValue(true);
        inativarContato.mockResolvedValue(undefined);
        refreshApex.mockResolvedValue(undefined);
        notifyRecordUpdateAvailable.mockResolvedValue(undefined);
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.resetAllMocks();
    });

    describe('leitura e estados', () => {
        it('mostra o carregamento e consulta a conta da página', async () => {
            const { element } = await criar();

            expect(buscar(element, 'carregando')).not.toBeNull();
            expect(tabela(element)).toBeNull();
            expect(getContatosAtivos.getLastConfig()).toEqual({ accountId: CONTA_A });
        });

        it('mostra nome, cargo e e-mail na ordem do servidor, inclusive com valores vazios', async () => {
            const contatos = [
                { id: '003B', nome: 'Ana', cargo: null, email: null },
                { id: '003A', nome: 'Bruno', cargo: 'Gerente', email: 'bruno@example.com' }
            ];
            const { element } = await criar(resposta(contatos));

            expect(tabela(element).data).toMatchObject(contatos);
            expect(idsNaTabela(element)).toEqual(['003B', '003A']);
            expect(tabela(element).columns.slice(0, 3).map((coluna) => coluna.fieldName)).toEqual([
                'nome',
                'cargo',
                'email'
            ]);
            expect(buscar(element, 'carregando')).toBeNull();
            expect(buscar(element, 'pagina-info')).toBeNull();
            expect(buscar(element, 'limite')).toBeNull();
        });

        it('mostra a mensagem de lista vazia', async () => {
            const { element } = await criar(resposta([]));

            expect(buscar(element, 'vazio')).not.toBeNull();
            expect(tabela(element)).toBeNull();
        });

        it('mostra a mensagem padrão no erro de leitura, sem o detalhe técnico', async () => {
            const { element } = await criar();
            getContatosAtivos.error({ message: 'You do not have access to the Apex class' });
            await flush();

            expect(buscar(element, 'erro').textContent).toBe('Erro de leitura');
            expect(buscar(element, 'carregando')).toBeNull();
        });

        it('avisa quando o limite de contatos foi excedido', async () => {
            const { element } = await criar(resposta(gerarContatos(2000), { limiteExcedido: true }));

            expect(buscar(element, 'limite')).not.toBeNull();
        });

        it('limpa a lista e volta à página 1 quando a conta muda', async () => {
            const { element } = await criar(resposta(gerarContatos(60)));
            await clicar(element, 'proxima');

            element.recordId = CONTA_B;
            await flush();
            expect(tabela(element)).toBeNull();
            expect(getContatosAtivos.getLastConfig()).toEqual({ accountId: CONTA_B });

            getContatosAtivos.emit(resposta(gerarContatos(70)));
            await flush();
            expect(buscar(element, 'pagina-info').textContent).toBe('Página 1 de 2 (70 contatos)');
        });
    });

    describe('paginação', () => {
        it('permite chegar aos 2.000 contatos, sem repetição nem omissão', async () => {
            const contatos = gerarContatos(2000);
            const { element } = await criar(resposta(contatos));
            const vistos = [...idsNaTabela(element)];

            for (let pagina = 2; pagina <= 40; pagina++) {
                // eslint-disable-next-line no-await-in-loop
                await clicar(element, 'proxima');
                vistos.push(...idsNaTabela(element));
            }

            expect(vistos).toEqual(contatos.map((contato) => contato.id));
            expect(buscar(element, 'pagina-info').textContent).toBe('Página 40 de 40 (2000 contatos)');
            expect(buscar(element, 'proxima').disabled).toBe(true);
        });

        it('volta à página anterior e desabilita o botão na primeira', async () => {
            const { element } = await criar(resposta(gerarContatos(51)));
            expect(buscar(element, 'anterior').disabled).toBe(true);

            await clicar(element, 'proxima');
            expect(idsNaTabela(element)).toEqual(['0030051']);
            expect(buscar(element, 'anterior').disabled).toBe(false);

            await clicar(element, 'anterior');
            expect(idsNaTabela(element)).toHaveLength(50);
            expect(buscar(element, 'anterior').disabled).toBe(true);
        });
    });

    describe('inativação', () => {
        it('mostra a coluna do botão, com o nome do contato, para quem pode inativar', async () => {
            const { element } = await criar(resposta(gerarContatos(1)));
            const coluna = tabela(element).columns.find((item) => item.type === 'button');

            expect(coluna.typeAttributes.name).toBe('inativar');
            expect(coluna.typeAttributes.title).toEqual({ fieldName: 'tituloBotao' });
            expect(tabela(element).data[0].tituloBotao).toBe('Inativar Contato 0001');
        });

        it('mostra a lista sem o botão para quem não pode inativar', async () => {
            const { element } = await criar(resposta(gerarContatos(1), { podeInativar: false }));

            expect(idsNaTabela(element)).toEqual(['0030001']);
            expect(tabela(element).columns.some((item) => item.type === 'button')).toBe(false);
        });

        it('não chama o servidor quando o usuário cancela e aceita uma nova tentativa', async () => {
            LightningConfirm.open.mockResolvedValue(false);
            const contatos = gerarContatos(2);
            const { element, toast } = await criar(resposta(contatos));

            clicarInativar(element, contatos[0]);
            await flush();
            expect(inativarContato).not.toHaveBeenCalled();
            expect(notifyRecordUpdateAvailable).not.toHaveBeenCalled();
            expect(toast).not.toHaveBeenCalled();
            expect(idsNaTabela(element)).toHaveLength(2);

            clicarInativar(element, contatos[0]);
            await flush();
            expect(LightningConfirm.open).toHaveBeenCalledTimes(2);
        });

        it('inativa após a confirmação, tira o contato da lista e atualiza do servidor', async () => {
            const contatos = gerarContatos(2);
            const { element, toast } = await criar(resposta(contatos));

            clicarInativar(element, contatos[0]);
            await flush();

            expect(LightningConfirm.open).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'Deseja inativar Contato 0001?' })
            );
            expect(inativarContato).toHaveBeenCalledWith({ contactId: '0030001' });
            expect(idsNaTabela(element)).toEqual(['0030002']);
            expect(toast).toHaveBeenCalledTimes(1);
            expect(toast).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'Contato 0001 foi inativado.', variant: 'success' })
            );
            expect(refreshApex).toHaveBeenCalledTimes(1);
            expect(refreshApex.mock.calls[0][0].data.contatos).toHaveLength(2);
            expect(notifyRecordUpdateAvailable).toHaveBeenCalledTimes(1);
            expect(notifyRecordUpdateAvailable).toHaveBeenCalledWith([{ recordId: '0030001' }]);
        });

        it('atualiza a conta de origem quando a conta muda durante a gravação', async () => {
            let concluir;
            inativarContato.mockReturnValue(
                new Promise((resolve) => {
                    concluir = resolve;
                })
            );
            const contatosA = gerarContatos(2);
            const { element } = await criar(resposta(contatosA));
            clicarInativar(element, contatosA[0]);
            await flush();

            element.recordId = CONTA_B;
            await flush();
            getContatosAtivos.emit(resposta([{ id: '003B', nome: 'Bia', cargo: null, email: null }]));
            await flush();
            concluir();
            await flush();

            expect(refreshApex).toHaveBeenCalledTimes(1);
            expect(refreshApex.mock.calls[0][0].data.contatos.map((contato) => contato.id)).toEqual([
                '0030001',
                '0030002'
            ]);
            expect(idsNaTabela(element)).toEqual(['003B']);
        });

        it('mantém o contato e mostra a mensagem do servidor quando a gravação falha', async () => {
            inativarContato.mockRejectedValue({ body: { message: 'Você não tem permissão.' } });
            const contatos = gerarContatos(2);
            const { element, toast } = await criar(resposta(contatos));

            clicarInativar(element, contatos[0]);
            await flush();

            expect(idsNaTabela(element)).toHaveLength(2);
            expect(refreshApex).not.toHaveBeenCalled();
            expect(notifyRecordUpdateAvailable).not.toHaveBeenCalled();
            expect(buscar(element, 'salvando')).toBeNull();
            expect(toast).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'Você não tem permissão.', variant: 'error' })
            );
        });

        it('usa a mensagem reserva quando o erro não traz texto', async () => {
            inativarContato.mockRejectedValue(new Error('falha de rede'));
            const contatos = gerarContatos(1);
            const { element, toast } = await criar(resposta(contatos));

            clicarInativar(element, contatos[0]);
            await flush();

            expect(toast).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'Erro de gravação', variant: 'error' })
            );
        });

        it('ignora o segundo clique enquanto a confirmação está aberta', async () => {
            let confirmar;
            LightningConfirm.open.mockReturnValue(
                new Promise((resolve) => {
                    confirmar = resolve;
                })
            );
            const contatos = gerarContatos(2);
            const { element } = await criar(resposta(contatos));

            clicarInativar(element, contatos[0]);
            clicarInativar(element, contatos[0]);
            confirmar(true);
            await flush();

            expect(LightningConfirm.open).toHaveBeenCalledTimes(1);
            expect(inativarContato).toHaveBeenCalledTimes(1);
        });

        it('mostra o indicador e ignora outro clique enquanto a gravação não termina', async () => {
            let concluir;
            inativarContato.mockReturnValue(
                new Promise((resolve) => {
                    concluir = resolve;
                })
            );
            const contatos = gerarContatos(2);
            const { element } = await criar(resposta(contatos));

            clicarInativar(element, contatos[0]);
            await flush();
            expect(buscar(element, 'salvando')).not.toBeNull();
            clicarInativar(element, contatos[1]);
            await flush();
            expect(LightningConfirm.open).toHaveBeenCalledTimes(1);

            concluir();
            await flush();
            expect(buscar(element, 'salvando')).toBeNull();
        });

        it('vai para a última página válida ao inativar o único contato da última página', async () => {
            const contatos = gerarContatos(101);
            const { element } = await criar(resposta(contatos));
            await clicar(element, 'proxima');
            await clicar(element, 'proxima');
            expect(idsNaTabela(element)).toEqual(['0030101']);

            clicarInativar(element, contatos[100]);
            await flush();

            expect(buscar(element, 'pagina-info').textContent).toBe('Página 2 de 2 (100 contatos)');
            expect(idsNaTabela(element)[0]).toBe('0030051');
        });

        it('mostra a lista vazia ao inativar o último contato da conta', async () => {
            const contatos = gerarContatos(1);
            const { element } = await criar(resposta(contatos));

            clicarInativar(element, contatos[0]);
            await flush();

            expect(buscar(element, 'vazio')).not.toBeNull();
        });

        it('não trata a falha do refreshApex como falha da inativação', async () => {
            refreshApex.mockImplementation(() => {
                getContatosAtivos.error({ message: 'falha' });
                return Promise.reject(new Error('falha'));
            });
            const contatos = gerarContatos(2);
            const { element, toast } = await criar(resposta(contatos));

            clicarInativar(element, contatos[0]);
            await flush();

            expect(toast).toHaveBeenCalledTimes(1);
            expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' }));
            expect(idsNaTabela(element)).toEqual(['0030002']);
            expect(buscar(element, 'erro')).toBeNull();
        });

        it('não trata a falha do aviso ao LDS como falha da inativação', async () => {
            notifyRecordUpdateAvailable.mockRejectedValue(new Error('falha'));
            const contatos = gerarContatos(2);
            const { element, toast } = await criar(resposta(contatos));

            clicarInativar(element, contatos[0]);
            await flush();

            expect(notifyRecordUpdateAvailable).toHaveBeenCalledTimes(1);
            expect(refreshApex).toHaveBeenCalledTimes(1);
            expect(toast).toHaveBeenCalledTimes(1);
            expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' }));
            expect(buscar(element, 'salvando')).toBeNull();
        });

        it('mostra nome com HTML como texto', async () => {
            const nome = '<img src=x onerror=alert(1)>';
            const contato = { id: '003H', nome, cargo: null, email: null };
            const { element } = await criar(resposta([contato]));

            expect(tabela(element).data[0].nome).toBe(nome);
            expect(element.shadowRoot.querySelector('img')).toBeNull();

            clicarInativar(element, contato);
            await flush();
            expect(LightningConfirm.open).toHaveBeenCalledWith(
                expect.objectContaining({ message: `Deseja inativar ${nome}?` })
            );
        });

        it('preserva caracteres especiais do nome nas mensagens', async () => {
            const contato = { id: '003X', nome: "Ana $& $' {0}", cargo: null, email: null };
            const { element } = await criar(resposta([contato]));

            clicarInativar(element, contato);
            await flush();

            expect(LightningConfirm.open).toHaveBeenCalledWith(
                expect.objectContaining({ message: "Deseja inativar Ana $& $' {0}?" })
            );
        });
    });
});
