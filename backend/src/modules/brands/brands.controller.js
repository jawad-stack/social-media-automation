import { createBrand, getBrandById, listBrands, updateBrand } from './brands.service.js';

export async function handleListBrands(req, res, next) {
  try {
    const brands = await listBrands(req.user.id);
    res.status(200).json({ success: true, data: { brands } });
  } catch (error) {
    next(error);
  }
}

export async function handleCreateBrand(req, res, next) {
  try {
    const brand = await createBrand(req.user.id, req.body);
    res.status(201).json({ success: true, data: { brand } });
  } catch (error) {
    next(error);
  }
}

export async function handleGetBrand(req, res, next) {
  try {
    const brand = await getBrandById(req.user.id, req.params.id);
    res.status(200).json({ success: true, data: { brand } });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateBrand(req, res, next) {
  try {
    const brand = await updateBrand(req.user.id, req.params.id, req.body);
    res.status(200).json({ success: true, data: { brand } });
  } catch (error) {
    next(error);
  }
}
