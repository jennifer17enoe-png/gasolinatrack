//! GasolinaTrack — registro de cargas de combustible en Solana.
//!
//! Unidades enteras utilizadas en todas las cuentas e instrucciones:
//!   - odómetro: metros (u64). 123.456 km => 123_456 m.
//!   - litros: mililitros (u64). 40.000 L => 40_000 ml.
//!   - precio por litro: milésimas de unidad monetaria (u64). 1,500 => 1_500.
//!   - importe total: milésimas de unidad monetaria (u64), calculado como
//!     litros_ml * precio_milli / 1000 (operación intermedia en u128).
//!   - fecha: Unix timestamp en segundos (i64).
//!
//! Semillas PDA:
//!   - VehicleProfile: ["vehicle", owner_pubkey, vehicle_id_bytes]
//!   - FuelEntry:      ["fuel", owner_pubkey, vehicle_id_bytes, sequence_le_bytes]
//!
//! `sequence` es un contador monotónico propio de cada vehículo. Garantiza PDA
//! única por carga y conserva el orden cronológico de las cargas.

use anchor_lang::prelude::*;

declare_id!("7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2");

/// Longitud máxima permitida para el identificador del vehículo.
pub const MAX_VEHICLE_ID_LEN: usize = 32;

#[program]
pub mod gasolinatrack {
    use super::*;

    /// Crea el perfil de un vehículo propiedad del firmante.
    pub fn create_vehicle(ctx: Context<CreateVehicle>, vehicle_id: String) -> Result<()> {
        let vehicle = &mut ctx.accounts.vehicle;

        vehicle.owner = ctx.accounts.owner.key();
        vehicle.vehicle_id = vehicle_id;
        vehicle.latest_odometer_m = 0;
        vehicle.created_at = Clock::get()?.unix_timestamp;
        vehicle.entry_seq = 0;
        vehicle.active_entries = 0;
        vehicle.bump = ctx.bumps.vehicle;

        Ok(())
    }

    /// Registra una carga de combustible. El importe se calcula siempre en el programa.
    pub fn register_entry(
        ctx: Context<RegisterEntry>,
        odometer_m: u64,
        liters_ml: u64,
        price_milli: u64,
    ) -> Result<()> {
        validate_entry_values(liters_ml, price_milli)?;

        let vehicle = &mut ctx.accounts.vehicle;
        if odometer_m == 0 || odometer_m <= vehicle.latest_odometer_m {
            return err!(GasolinaError::InvalidOdometer);
        }

        let sequence = vehicle.entry_seq;
        let total_milli = calculate_total(liters_ml, price_milli)?;

        let entry = &mut ctx.accounts.entry;
        entry.owner = ctx.accounts.owner.key();
        entry.vehicle = vehicle.key();
        entry.sequence = sequence;
        entry.odometer_m = odometer_m;
        entry.liters_ml = liters_ml;
        entry.price_milli = price_milli;
        entry.total_milli = total_milli;
        entry.created_at = Clock::get()?.unix_timestamp;
        entry.bump = ctx.bumps.entry;

        vehicle.entry_seq = vehicle
            .entry_seq
            .checked_add(1)
            .ok_or(GasolinaError::ArithmeticOverflow)?;
        vehicle.active_entries = vehicle
            .active_entries
            .checked_add(1)
            .ok_or(GasolinaError::ArithmeticOverflow)?;
        vehicle.latest_odometer_m = odometer_m;

        Ok(())
    }

    /// Modifica litros, precio y/o kilómetro de una carga existente.
    ///
    /// Los `remaining_accounts` deben contener TODAS las demás cargas activas
    /// del vehículo. El programa exige que el número coincida con
    /// `VehicleProfile.active_entries - 1`, de modo que el cliente no pueda
    /// ocultar cargas para falsear el orden cronológico.
    pub fn update_entry(
        ctx: Context<UpdateEntry>,
        odometer_m: u64,
        liters_ml: u64,
        price_milli: u64,
    ) -> Result<()> {
        validate_entry_values(liters_ml, price_milli)?;
        if odometer_m == 0 {
            return err!(GasolinaError::InvalidOdometer);
        }

        let vehicle = &ctx.accounts.vehicle;
        if vehicle.active_entries == 0 {
            return err!(GasolinaError::InvalidEntrySet);
        }

        let other_entries = load_other_entries(
            ctx.remaining_accounts,
            &ctx.accounts.owner.key(),
            &vehicle.key(),
            vehicle.active_entries - 1,
            ctx.accounts.entry.sequence,
        )?;

        // El orden por `sequence` debe conservarse de forma estricta.
        for other in &other_entries {
            if other.sequence < ctx.accounts.entry.sequence && other.odometer_m >= odometer_m {
                return err!(GasolinaError::ChronologyViolation);
            }
            if other.sequence > ctx.accounts.entry.sequence && other.odometer_m <= odometer_m {
                return err!(GasolinaError::ChronologyViolation);
            }
        }

        let total_milli = calculate_total(liters_ml, price_milli)?;
        let entry = &mut ctx.accounts.entry;
        entry.odometer_m = odometer_m;
        entry.liters_ml = liters_ml;
        entry.price_milli = price_milli;
        entry.total_milli = total_milli;

        // Recalculamos el último kilómetro a partir del conjunto completo.
        let mut latest = odometer_m;
        for other in &other_entries {
            latest = latest.max(other.odometer_m);
        }
        let vehicle = &mut ctx.accounts.vehicle;
        vehicle.latest_odometer_m = latest;

        Ok(())
    }

    /// Cierra la carga más reciente y devuelve el alquiler al propietario.
    ///
    /// Los `remaining_accounts` deben contener TODAS las demás cargas activas
    /// del vehículo para poder recalcular el último kilómetro restante.
    pub fn delete_entry(ctx: Context<DeleteEntry>) -> Result<()> {
        let vehicle = &ctx.accounts.vehicle;
        if vehicle.active_entries == 0 {
            return err!(GasolinaError::InvalidEntrySet);
        }

        let other_entries = load_other_entries(
            ctx.remaining_accounts,
            &ctx.accounts.owner.key(),
            &vehicle.key(),
            vehicle.active_entries - 1,
            ctx.accounts.entry.sequence,
        )?;

        let is_latest = other_entries
            .iter()
            .all(|other| other.sequence < ctx.accounts.entry.sequence);
        if !is_latest {
            return err!(GasolinaError::EntryNotLatest);
        }

        let mut previous_odometer_m = 0u64;
        for other in &other_entries {
            previous_odometer_m = previous_odometer_m.max(other.odometer_m);
        }

        let vehicle = &mut ctx.accounts.vehicle;
        vehicle.active_entries = vehicle
            .active_entries
            .checked_sub(1)
            .ok_or(GasolinaError::ArithmeticOverflow)?;
        vehicle.latest_odometer_m = previous_odometer_m;

        Ok(())
    }
}

// ---------------------------------------------------------------------------
// Contextos de cuentas
// ---------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(vehicle_id: String)]
pub struct CreateVehicle<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + VehicleProfile::INIT_SPACE,
        seeds = [b"vehicle", owner.key().as_ref(), vehicle_id.as_bytes()],
        bump,
        constraint = !vehicle_id.trim().is_empty() @ GasolinaError::EmptyVehicleId,
        constraint = vehicle_id.len() <= MAX_VEHICLE_ID_LEN @ GasolinaError::VehicleIdTooLong,
    )]
    pub vehicle: Account<'info, VehicleProfile>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RegisterEntry<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vehicle", owner.key().as_ref(), vehicle.vehicle_id.as_bytes()],
        bump = vehicle.bump,
        constraint = vehicle.owner == owner.key() @ GasolinaError::Unauthorized,
    )]
    pub vehicle: Account<'info, VehicleProfile>,

    #[account(
        init,
        payer = owner,
        space = 8 + FuelEntry::INIT_SPACE,
        seeds = [
            b"fuel",
            owner.key().as_ref(),
            vehicle.vehicle_id.as_bytes(),
            vehicle.entry_seq.to_le_bytes().as_ref(),
        ],
        bump,
    )]
    pub entry: Account<'info, FuelEntry>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateEntry<'info> {
    pub owner: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vehicle", owner.key().as_ref(), vehicle.vehicle_id.as_bytes()],
        bump = vehicle.bump,
        constraint = vehicle.owner == owner.key() @ GasolinaError::Unauthorized,
    )]
    pub vehicle: Account<'info, VehicleProfile>,

    #[account(
        mut,
        seeds = [
            b"fuel",
            owner.key().as_ref(),
            vehicle.vehicle_id.as_bytes(),
            entry.sequence.to_le_bytes().as_ref(),
        ],
        bump = entry.bump,
        constraint = entry.owner == owner.key() @ GasolinaError::Unauthorized,
        constraint = entry.vehicle == vehicle.key() @ GasolinaError::InvalidVehicleRelation,
    )]
    pub entry: Account<'info, FuelEntry>,
}

#[derive(Accounts)]
pub struct DeleteEntry<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        mut,
        seeds = [b"vehicle", owner.key().as_ref(), vehicle.vehicle_id.as_bytes()],
        bump = vehicle.bump,
        constraint = vehicle.owner == owner.key() @ GasolinaError::Unauthorized,
    )]
    pub vehicle: Account<'info, VehicleProfile>,

    #[account(
        mut,
        close = owner,
        seeds = [
            b"fuel",
            owner.key().as_ref(),
            vehicle.vehicle_id.as_bytes(),
            entry.sequence.to_le_bytes().as_ref(),
        ],
        bump = entry.bump,
        constraint = entry.owner == owner.key() @ GasolinaError::Unauthorized,
        constraint = entry.vehicle == vehicle.key() @ GasolinaError::InvalidVehicleRelation,
    )]
    pub entry: Account<'info, FuelEntry>,
}

// ---------------------------------------------------------------------------
// Cuentas
// ---------------------------------------------------------------------------

#[account]
#[derive(InitSpace)]
pub struct VehicleProfile {
    pub owner: Pubkey,
    #[max_len(32)]
    pub vehicle_id: String,
    /// Último odómetro registrado, en metros.
    pub latest_odometer_m: u64,
    pub created_at: i64,
    /// Próximo número de secuencia (también semilla PDA de la siguiente carga).
    pub entry_seq: u64,
    /// Cargas activas; se incrementa al registrar y se reduce al cerrar.
    pub active_entries: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct FuelEntry {
    pub owner: Pubkey,
    pub vehicle: Pubkey,
    pub sequence: u64,
    pub odometer_m: u64,
    pub liters_ml: u64,
    pub price_milli: u64,
    pub total_milli: u64,
    pub created_at: i64,
    pub bump: u8,
}

// ---------------------------------------------------------------------------
// Utilidades internas
// ---------------------------------------------------------------------------

fn validate_entry_values(liters_ml: u64, price_milli: u64) -> Result<()> {
    if liters_ml == 0 {
        return err!(GasolinaError::InvalidLiters);
    }
    if price_milli == 0 {
        return err!(GasolinaError::InvalidPrice);
    }
    Ok(())
}

/// litros_ml * precio_milli / 1000 => milésimas de moneda.
/// Se usa u128 para el producto y se comprueba la conversión final a u64.
fn calculate_total(liters_ml: u64, price_milli: u64) -> Result<u64> {
    (liters_ml as u128)
        .checked_mul(price_milli as u128)
        .and_then(|product| product.checked_div(1000))
        .and_then(|total| u64::try_from(total).ok())
        .ok_or_else(|| GasolinaError::ArithmeticOverflow.into())
}

/// Datos mínimos de una carga ajena. Se copian los valores para no propagar
/// los lifetimes de `AccountInfo` fuera de esta función.
#[derive(Clone, Copy)]
struct OtherEntry {
    sequence: u64,
    odometer_m: u64,
}

fn load_other_entries(
    infos: &[AccountInfo],
    owner: &Pubkey,
    vehicle: &Pubkey,
    expected: u64,
    target_sequence: u64,
) -> Result<Vec<OtherEntry>> {
    if infos.len() as u64 != expected {
        return err!(GasolinaError::InvalidEntrySet);
    }

    let mut seen: Vec<Pubkey> = Vec::with_capacity(infos.len());
    let mut entries: Vec<OtherEntry> = Vec::with_capacity(infos.len());

    for info in infos {
        let key = info.key();
        if seen.contains(&key) {
            return err!(GasolinaError::InvalidEntrySet);
        }
        seen.push(key);

        if info.owner != &ID {
            return err!(GasolinaError::InvalidEntrySet);
        }
        let data = info.try_borrow_data()?;
        let mut slice: &[u8] = &data;
        let entry = FuelEntry::try_deserialize(&mut slice)?;
        if entry.owner != *owner || entry.vehicle != *vehicle || entry.sequence == target_sequence {
            return err!(GasolinaError::InvalidEntrySet);
        }
        entries.push(OtherEntry {
            sequence: entry.sequence,
            odometer_m: entry.odometer_m,
        });
    }

    Ok(entries)
}

#[error_code]
pub enum GasolinaError {
    #[msg("El identificador del vehículo no puede estar vacío.")]
    EmptyVehicleId,
    #[msg("El identificador del vehículo excede 32 caracteres.")]
    VehicleIdTooLong,
    #[msg("Los litros deben ser mayores que cero.")]
    InvalidLiters,
    #[msg("El precio por litro debe ser mayor que cero.")]
    InvalidPrice,
    #[msg("El kilómetro debe ser mayor que cero y mayor que el último registrado.")]
    InvalidOdometer,
    #[msg("La wallet firmante no es la propietaria de la cuenta.")]
    Unauthorized,
    #[msg("La carga no pertenece al perfil del vehículo indicado.")]
    InvalidVehicleRelation,
    #[msg("El conjunto de cargas entregado no coincide con el perfil.")]
    InvalidEntrySet,
    #[msg("La modificación rompe el orden cronológico de las cargas.")]
    ChronologyViolation,
    #[msg("Solamente se puede eliminar la carga más reciente.")]
    EntryNotLatest,
    #[msg("Desbordamiento aritmético al calcular el importe.")]
    ArithmeticOverflow,
}
