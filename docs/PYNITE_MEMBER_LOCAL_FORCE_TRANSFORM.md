# PyNite member-local force transformation

**Status:** pure transformation primitive with regression tests; not yet wired into the solver worker or equilibrium aggregation.  
**Parent:** PR #341, branch `feat/pynite-global-load-direction-vectors`.  
**Authoritative implementation reference:** `Pynite/Member3D.py::Member3D.T` at immutable revision [88787712a4b0ff2269d266dbef75612e7f8802a9](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/Member3D.py).

## Contract

`pynite_member_local_basis(i, j, rotation_degrees)` reproduces the pinned source's local x/y/z axes:

- Local x follows the i-to-j member axis.
- Vertical members use the pinned global-X local-y convention.
- Horizontal members use global Y as the reference for local y.
- Other members derive local z from the member projection onto global XZ and local y from z cross x.
- Member roll rotates y and z about x using Rodrigues' formula.

The returned basis is three rows, each local unit axis expressed in global XYZ. `member_local_force_to_global` maps only exact local force directions `Fx/Fy/Fz` and magnitudes in N to a global XYZ force vector in N. It does not map local moments, distributed-load arrays, or the 12-component member action vector.

## Numerical checks

Six unittest methods cover horizontal, vertical, inclined, right-handed orthonormal basis, 90-degree roll, translation invariance, and invalid geometry/direction/numeric inputs. Tests use closed-form direction-cosine expectations and do not fabricate solver results.

The helper uses a 1e-9 m minimum member length and 1e-8 basis orthonormality acceptance threshold. These are adapter-domain guards, not structural tolerances.

## Solver provenance and limitations

The worker remains pinned to PyNiteFEA 3.2.1, source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, MIT. No dependency change is made. PyNite's `Member3D.T()` implementation is the source of the convention mirrored here.

This primitive is not yet connected to worker load submission or equilibrium calculations. Local moments, end-action transformation, linearly varying load endpoint vectors, support reaction verification, singularity/conditioning and internal mechanisms remain outstanding. No structural adequacy or code-compliance claim is made; qualified human engineering review remains mandatory.
