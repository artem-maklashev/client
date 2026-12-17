import React, { useEffect, useMemo, useState } from "react";
import GypsumBoard from "../../../../model/gypsumBoard/GypsumBoard";
import MaterialConsumption from "../../../../model/specification/MaterialConsumption";
import Specification from "../../../../model/specification/Specification";
import { Form, Modal, Table } from "react-bootstrap";
import 'bootstrap/dist/css/bootstrap.min.css';
import ProductionList from "../../../../model/production/ProductionList";
import ApiService from "../../../../service/ApiService";
import { getUserRole } from "../../../../service/Api";
import "./modal.css"

interface EditConsumpionProps {
    show: boolean;
    specifications: Specification[];
    product: GypsumBoard | null;
    produtionList: ProductionList;
    productionTotal: number;
    onHide: () => void;
    onSave: (updatedConsumptions: MaterialConsumption[]) => void;
}

const EditConsumptionModal: React.FC<EditConsumpionProps> = ({
    show, specifications, product, productionTotal, produtionList, onHide, onSave
}) => {
    const [draftConsumption, setDraftConsumption] = useState<MaterialConsumption[]>([]);

    // Спецификация всегда приводится в соответствие с выбранным гипсокартоном.
    // Родитель (ReportModalPage) может передать список, полученный по устаревшему
    // или «соседнему» product.id, поэтому:
    //  - фильтруем материалы по product.id (если в данных есть связь с продуктом);
    //  - не мутируем проп, а сортируем копию.
    const filteredSpecifications = useMemo(() => {
        const list = Array.isArray(specifications) ? specifications : [];
        const productId = product != null ? Number(product.id) : NaN;
        const hasProductInfo = list.some(
            (item) => item.product != null && item.product.id != null
        );
        const relevant =
            hasProductInfo && !Number.isNaN(productId)
                ? list.filter((item) => Number(item.product?.id) === productId)
                : list;
        console.log("Specifications for product", product?.id, ":", relevant);
        return [...relevant].sort((a, b) => a.material.id - b.material.id);
    }, [specifications, product]);

    useEffect(() => {
        const buildEmptyConsumption = (): MaterialConsumption[] =>
            filteredSpecifications.map(
                (item) =>
                    new MaterialConsumption(
                        -1,
                        produtionList ?? new ProductionList(),
                        item.material,
                        0
                    )
            );

        const fetchConsumptionData = async (): Promise<MaterialConsumption[]> => {
            if (!produtionList) {
                return buildEmptyConsumption();
            }

            const data = await ApiService.fetchConsumption(produtionList);
            if (data.length === 0) {
                return buildEmptyConsumption();
            }

            // Оставляем только материалы из спецификации данного продукта,
            // чтобы в модалку не попадал расход «чужих» гипсокартонов.
            const allowedMaterialIds = new Set(
                filteredSpecifications.map((item) => item.material.id)
            );
            const relevant = data.filter((consumption) =>
                allowedMaterialIds.has(consumption.material.id)
            );
            console.log("Получен расход в размере", relevant.length);
            return relevant.length > 0 ? relevant : buildEmptyConsumption();
        };

        const getConsumption = async () => {
            const consumption = await fetchConsumptionData();
            setDraftConsumption(consumption);
            console.log("Consumption length:", consumption.length);
        };

        getConsumption();
    }, [produtionList, filteredSpecifications]);

    const getMaterialConsumption = (specification: Specification) => {
        const factQuantity = draftConsumption.find(item => item.material.id === specification.material.id);
        return factQuantity ? factQuantity.quantity : 0;
    };

    const handleHide = (): void => {
        setDraftConsumption([]);
        onHide();
    };

    const getDifference = (entry: Specification) => {
        return getMaterialConsumption(entry) - entry.quantity * productionTotal;
    };

    const handleMaterialConsumptionChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>, entry: Specification) => {
        const findConsumption = draftConsumption.find((cons) => cons.material.id === entry.material.id)
        if (!findConsumption) {
            draftConsumption.push(new MaterialConsumption(-1, produtionList, entry.material, 0))
        }
        const updatedConsumption = draftConsumption.map((item) =>
            item.material.id === entry.material.id
                ? new MaterialConsumption(item.id, item.productionList, item.material, Number(event.target.value))
                : item
        );
        setDraftConsumption(updatedConsumption);
    };

    const handleSave = (): void => {
        const consumptions = draftConsumption.filter((consumption) => consumption.quantity > 0);
        onSave(consumptions);
    };

    return (
        <Modal
            show={show}
            onHide={handleHide}
            scrollable={true}
            animation={true}
            size="lg"
            backdrop="static"
            keyboard={false}
            centered
            className="modern-modal"
        >
            <Modal.Header className="border-0 pb-0">
                <Modal.Title className="fw-bold fs-4 text-dark">Расход материалов</Modal.Title>
                <button
                    type="button"
                    className="btn-close"
                    onClick={handleHide}
                    aria-label="Close"
                />
            </Modal.Header>

            <Modal.Body className="pt-0">
                <div className="table-container-modal">
                    <Table hover className="modern-table-modal mb-0">
                        <thead className="bg-light">
                            <tr>
                                <th className="ps-4 py-3 text-start fw-semibold text-muted small">Наименование</th>
                                <th className="py-3 text-end fw-semibold text-muted small">Норма</th>
                                <th className="py-3 text-end fw-semibold text-muted small">По норме</th>
                                <th className="py-3 text-end fw-semibold text-muted small">Факт</th>
                                <th className="pe-4 py-3 text-end fw-semibold text-muted small">Отклонение</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredSpecifications.length > 0 ? (
                                filteredSpecifications.map((entry) => {
                                    const difference = getDifference(entry);
                                    const percentDiff = entry.quantity && productionTotal
                                        ? (difference * 100 / (entry.quantity * productionTotal)).toFixed(2)
                                        : '--';

                                    return (
                                        <tr key={entry.id} className="align-middle">
                                            <td className="ps-4 fw-medium">{entry.material.name}</td>
                                            <td className="text-end">{entry.quantity}</td>
                                            <td className="text-end">{(entry.quantity * productionTotal).toFixed(2)}</td>
                                            <td className="pe-3">
                                                <Form.Control
                                                    type="number"
                                                    defaultValue={getMaterialConsumption(entry)}
                                                    size="sm"
                                                    onChange={(event) => handleMaterialConsumptionChange(event, entry)}
                                                    className="modern-input-modal"
                                                />
                                            </td>
                                            <td className={`pe-4 text-center fw-medium ${difference > 0 ? 'text-danger' : 'text-success'}`}>
                                                <div className="d-flex flex-column">
                                                    <span>{difference.toFixed(2)}</span>
                                                    <small className={`badge ${difference > 0 ? 'bg-danger-light' : 'bg-success-light'} rounded-pill`}>
                                                        {percentDiff}%
                                                    </small>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan={5} className="text-center py-4 text-muted">
                                        <i className="bi bi-database-exclamation me-2" />
                                        Нет данных
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </Table>
                </div>
            </Modal.Body>

            <Modal.Footer className="border-0 pt-0">
                <button
                    className="btn btn-outline-secondary me-2 px-4"
                    onClick={onHide}
                >
                    Отмена
                </button>
                <button
                    className="btn btn-primary px-4"
                    onClick={handleSave}
                    disabled={!['USER', 'ADMIN', 'GB_ADMIN'].includes(getUserRole())}
                >
                    <i className="bi bi-check-circle me-2" />
                    Сохранить
                </button>
            </Modal.Footer>
        </Modal>
    );
};

export default EditConsumptionModal;
